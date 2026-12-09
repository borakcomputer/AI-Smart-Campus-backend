process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_for_jest_suite_12345";
process.env.GEMINI_API_KEY = "replace_me";

const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../models/User", () => ({ findById: jest.fn() }));
jest.mock("../models/Student", () => ({ findOne: jest.fn() }));
jest.mock("../models/Teacher", () => ({ findOne: jest.fn() }));
jest.mock("../models/Department", () => ({
  find: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([{ _id: "d1", name: "Computer Science", code: "CSE" }]) }) }),
}));
jest.mock("../models/Notice", () => ({
  find: jest.fn().mockReturnValue({
    sort: jest.fn().mockReturnValue({
      limit: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
    }),
  }),
}));
jest.mock("../models/KnowledgeDocument", () => ({ find: jest.fn() }));
jest.mock("../models/AssistantConversation", () => {
  const ctor = jest.fn(function (data) {
    Object.assign(this, data);
    this._id = "conv1";
    this.messages = data.messages || [];
    this.save = jest.fn().mockImplementation(async () => {
      this.messages = this.messages.map((m, idx) => ({ ...m, _id: m._id || `msg${idx + 1}` }));
      return this;
    });
  });
  ctor.find = jest.fn();
  ctor.findById = jest.fn();
  return ctor;
});
jest.mock("../models/AssistantFeedback", () => ({
  find: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }),
  findOneAndUpdate: jest.fn(),
}));

const User = require("../models/User");
const Student = require("../models/Student");
const KnowledgeDocument = require("../models/KnowledgeDocument");
const Notice = require("../models/Notice");
const AssistantConversation = require("../models/AssistantConversation");
const app = require("../server");

function authAs(id, role) {
  const token = jwt.sign({ id, role }, process.env.JWT_SECRET);
  User.findById.mockReturnValue({
    select: jest.fn().mockResolvedValue({ _id: id, name: role, email: `${role}@test.com`, role }),
  });
  return token;
}

describe("AI Campus Assistant Module", () => {
  beforeEach(() => jest.clearAllMocks());

  test("Answers Bangla question with approved source citation", async () => {
    const token = authAs("stu1", "student");
    Student.findOne.mockReturnValue({ select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue({ department: "d1" }) }) });
    KnowledgeDocument.find.mockReturnValue({
      lean: jest.fn().mockResolvedValue([
        {
          _id: "k1",
          title: "উপস্থিতি বা Attendance নীতিমালা",
          content: "ফাইনাল পরীক্ষায় অংশগ্রহণের জন্য ন্যূনতম ৭৫% উপস্থিতি থাকা বাধ্যতামূলক।",
          category: "Attendance & Routine",
          sourceReference: "Academic Regulation 3.2",
          tags: ["attendance", "উপস্থিতি"],
          status: "approved",
        },
      ]),
    });

    const res = await request(app)
      .post("/api/assistant/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ message: "কত শতাংশ উপস্থিতি থাকতে হবে?" });

    expect(res.status).toBe(200);
    expect(res.body.fallback).toBe(false);
    expect(res.body.sources.length).toBe(1);
    expect(res.body.sources[0].title).toContain("Attendance");
  });

  test("Answers question grounded in published Notice Board notices", async () => {
    const token = authAs("stu1", "student");
    Student.findOne.mockReturnValue({ select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(null) }) });
    KnowledgeDocument.find.mockReturnValue({ lean: jest.fn().mockResolvedValue([]) });
    Notice.find.mockReturnValue({
      sort: jest.fn().mockReturnValue({
        limit: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([
            {
              _id: "n1",
              title: "Midterm Exam Routine Notice",
              body: "Midterm exams start on 20 December 2026.",
              audience: "students",
              createdAt: new Date("2026-12-01"),
            },
          ]),
        }),
      }),
    });

    const res = await request(app)
      .post("/api/assistant/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ message: "When do midterm exams start?" });

    expect(res.status).toBe(200);
    expect(res.body.fallback).toBe(false);
    expect(res.body.sources[0].title).toBe("Midterm Exam Routine Notice");
  });

  test("Returns safe no-answer fallback when no approved document matches", async () => {
    const token = authAs("stu1", "student");
    Student.findOne.mockReturnValue({ select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue(null) }) });
    KnowledgeDocument.find.mockReturnValue({ lean: jest.fn().mockResolvedValue([]) });

    const res = await request(app)
      .post("/api/assistant/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ message: "হোস্টেলের ডিনারে আজ কী রান্না হবে?" });

    expect(res.status).toBe(200);
    expect(res.body.fallback).toBe(true);
    expect(res.body.sources).toEqual([]);
    expect(res.body.message.content).toContain("অনুমোদিত ডেটাবেসে পাওয়া যায়নি");
  });

  test("POST /api/assistant/suggest-category returns suggested category and priority", async () => {
    const token = authAs("stu1", "student");
    const res = await request(app)
      .post("/api/assistant/suggest-category")
      .set("Authorization", `Bearer ${token}`)
      .send({ subject: "Lab WiFi down", description: "Internet not working in Lab 3" });

    expect(res.status).toBe(200);
    expect(res.body.suggestedCategory).toBe("IT/Network");
    expect(res.body.suggestedPriority).toBe("high");
  });

  test("Student cannot view another student's conversation history (403)", async () => {
    const token = authAs("stu2", "student");
    AssistantConversation.findById.mockReturnValue({
      lean: jest.fn().mockResolvedValue({ _id: "conv1", userId: "stu1", messages: [] }),
    });

    const res = await request(app)
      .get("/api/assistant/conversations/conv1")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test("Rejects overly long question payload (>1000 chars)", async () => {
    const token = authAs("stu1", "student");
    const res = await request(app)
      .post("/api/assistant/chat")
      .set("Authorization", `Bearer ${token}`)
      .send({ message: "a".repeat(1001) });

    expect(res.status).toBe(400);
  });
});
