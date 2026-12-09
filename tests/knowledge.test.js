process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_for_jest_suite_12345";

const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../models/User", () => ({ findById: jest.fn() }));
jest.mock("../models/Notice", () => ({
  find: jest.fn().mockReturnValue({ sort: jest.fn().mockReturnValue({ limit: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }) }) }),
}));
jest.mock("../models/AuditLog", () => ({ create: jest.fn().mockResolvedValue({}) }));
jest.mock("../models/KnowledgeDocument", () => {
  const ctor = jest.fn();
  ctor.find = jest.fn();
  ctor.findById = jest.fn();
  return ctor;
});
jest.mock("../models/KnowledgeChunk", () => ({
  deleteMany: jest.fn().mockResolvedValue({}),
  insertMany: jest.fn().mockResolvedValue([]),
  countDocuments: jest.fn().mockResolvedValue(2),
}));

const User = require("../models/User");
const KnowledgeDocument = require("../models/KnowledgeDocument");
const KnowledgeChunk = require("../models/KnowledgeChunk");
const { isEffectiveNow, retrieveApprovedKnowledge } = require("../services/retrievalService");
const app = require("../server");

function authAs(id, role) {
  const token = jwt.sign({ id, role }, process.env.JWT_SECRET);
  User.findById.mockReturnValue({
    select: jest.fn().mockResolvedValue({ _id: id, name: role, email: `${role}@test.com`, role }),
  });
  return token;
}

describe("Approved Knowledge Base Module", () => {
  beforeEach(() => jest.clearAllMocks());

  test("isEffectiveNow excludes draft, archived, future, and expired docs", () => {
    const now = new Date("2026-12-08T00:00:00Z");
    expect(isEffectiveNow({ status: "draft" }, now)).toBe(false);
    expect(isEffectiveNow({ status: "archived" }, now)).toBe(false);
    expect(isEffectiveNow({ status: "approved", effectiveFrom: "2026-12-20T00:00:00Z" }, now)).toBe(false);
    expect(isEffectiveNow({ status: "approved", effectiveTo: "2026-12-01T00:00:00Z" }, now)).toBe(false);
    expect(isEffectiveNow({ status: "approved", effectiveFrom: "2026-12-01T00:00:00Z", effectiveTo: "2026-12-30T00:00:00Z" }, now)).toBe(true);
  });

  test("retrieveApprovedKnowledge queries only approved + active date docs and ranks Bangla matches", async () => {
    KnowledgeDocument.find.mockReturnValue({
      lean: jest.fn().mockResolvedValue([
        {
          _id: "k1",
          title: "পরীক্ষার ফলাফল ও CGPA নিয়ম",
          content: "CGPA হিসাব করা হয় Final পরীক্ষার GPA ও credit দিয়ে।",
          category: "Exam & Result",
          tags: ["cgpa", "ফলাফল"],
          status: "approved",
        },
        {
          _id: "k2",
          title: "লাইব্রেরি নিয়ম",
          content: "সর্বোচ্চ ২টি বই ৭ দিনের জন্য নেওয়া যাবে।",
          category: "Rules & Policy",
          tags: ["library"],
          status: "approved",
        },
      ]),
    });

    const results = await retrieveApprovedKnowledge("CGPA এবং ফলাফল হিসাব হয় কীভাবে?");
    expect(KnowledgeDocument.find).toHaveBeenCalledWith(
      expect.objectContaining({ status: "approved" })
    );
    expect(results.length).toBe(1);
    expect(results[0]._id).toBe("k1");
  });

  test("Admin can approve a knowledge document and trigger reindexing", async () => {
    const token = authAs("admin1", "admin");
    const mockDoc = {
      _id: "doc1",
      title: "Attendance Rule",
      content: "Minimum 75% attendance required.",
      status: "draft",
      version: 1,
      tags: ["attendance"],
      auditLogs: [],
      save: jest.fn().mockResolvedValue(true),
    };
    KnowledgeDocument.findById.mockResolvedValue(mockDoc);

    const res = await request(app)
      .patch("/api/admin/knowledge/doc1/status")
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "approved", note: "Verified by Principal" });

    expect(res.status).toBe(200);
    expect(mockDoc.status).toBe("approved");
    expect(mockDoc.approvedBy).toBe("admin1");
    expect(mockDoc.auditLogs.some((l) => l.action === "status_approved")).toBe(true);
    expect(KnowledgeChunk.insertMany).toHaveBeenCalled();
  });

  test("Student cannot create knowledge documents (403)", async () => {
    const token = authAs("stu1", "student");
    const res = await request(app)
      .post("/api/admin/knowledge")
      .set("Authorization", `Bearer ${token}`)
      .send({ title: "Fake Rule", content: "No exams", sourceReference: "Fake" });

    expect(res.status).toBe(403);
  });
});
