process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_for_jest_suite_12345";
process.env.GEMINI_API_KEY = "replace_me";

const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../models/User", () => ({ findById: jest.fn(), find: jest.fn() }));
jest.mock("../models/AuditLog", () => ({ create: jest.fn().mockResolvedValue({}) }));
jest.mock("../models/Department", () => ({
  find: jest.fn().mockReturnValue({ select: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([{ _id: "d1", name: "Computer Science", code: "CSE" }]) }) }),
}));
jest.mock("../models/Complaint", () => ({
  exists: jest.fn().mockResolvedValue(false),
  create: jest.fn(),
  find: jest.fn(),
  findById: jest.fn(),
  findOne: jest.fn(),
}));
jest.mock("../models/ComplaintStatusHistory", () => ({
  create: jest.fn().mockResolvedValue({}),
  find: jest.fn().mockReturnValue({ populate: jest.fn().mockReturnValue({ sort: jest.fn().mockReturnValue({ lean: jest.fn().mockResolvedValue([]) }) }) }),
}));
jest.mock("../models/ComplaintComment", () => ({
  create: jest.fn(),
  find: jest.fn(),
}));

const User = require("../models/User");
const Complaint = require("../models/Complaint");
const ComplaintComment = require("../models/ComplaintComment");
const ComplaintStatusHistory = require("../models/ComplaintStatusHistory");
const { redactPII, validateClassificationJson } = require("../services/aiProvider");
const app = require("../server");

function authAs(id, role) {
  const token = jwt.sign({ id, role }, process.env.JWT_SECRET);
  User.findById.mockReturnValue({
    select: jest.fn().mockResolvedValue({ _id: id, name: role, email: `${role}@test.com`, role }),
  });
  return token;
}

describe("Smart Complaint & AI Classification Module", () => {
  beforeEach(() => jest.clearAllMocks());

  test("redactPII strips emails, phones, and roll numbers", () => {
    const out = redactPII("Contact me at rahim@gmail.com or 01712345678, Roll: CSE-101");
    expect(out).not.toContain("rahim@gmail.com");
    expect(out).not.toContain("01712345678");
    expect(out).not.toContain("CSE-101");
  });

  test("validateClassificationJson enforces valid category/priority schema", () => {
    const valid = validateClassificationJson(
      {
        suggestedCategory: "InvalidCategory",
        suggestedDepartment: "CSE",
        suggestedPriority: "URGENT",
        confidence: 1.5,
        shortSummary: "Wifi down",
      },
      [{ _id: "d1", name: "Computer Science", code: "CSE" }]
    );
    expect(valid.suggestedCategory).toBe("Other");
    expect(valid.suggestedPriority).toBe("urgent");
    expect(valid.confidence).toBe(0.5);
    expect(valid.suggestedDepartmentId).toBe("d1");
  });

  test("Submitting complaint generates unique ticket number and stores AI suggestion without overwriting official fields", async () => {
    const token = authAs("stu1", "student");
    const createdDoc = {
      _id: "c1",
      ticketNumber: "SC-20261208-ABCD1234",
      submittedBy: "stu1",
      submitterRole: "student",
      category: "Other",
      priority: "normal",
      subject: "Campus WiFi not working in Lab 2",
      description: "Internet is down since morning",
      status: "Submitted",
      save: jest.fn().mockResolvedValue(true),
    };
    Complaint.create.mockResolvedValue(createdDoc);

    const res = await request(app)
      .post("/api/complaints")
      .set("Authorization", `Bearer ${token}`)
      .send({ subject: createdDoc.subject, description: createdDoc.description, category: "Other" });

    expect(res.status).toBe(201);
    expect(res.body.ticketNumber).toMatch(/^SC-\d{8}-[A-F0-9]{8}$/);
    expect(createdDoc.aiSuggestion.category).toBe("IT/Network");
    expect(createdDoc.category).toBe("Other");
    expect(createdDoc.aiSuggestion.reviewAction).toBe("pending");
  });

  test("Student cannot view another student's private ticket even if they know the ticketNumber (403)", async () => {
    const token = authAs("stu2", "student");
    Complaint.findOne.mockResolvedValue({
      _id: "c1",
      ticketNumber: "SC-20261208-ABCD1234",
      submittedBy: "stu1",
      assignedTo: null,
    });

    const res = await request(app)
      .get("/api/complaints/SC-20261208-ABCD1234")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
  });

  test("Internal comments are hidden from the student owner", async () => {
    const token = authAs("stu1", "student");
    const doc = {
      _id: "c1",
      ticketNumber: "SC-20261208-ABCD1234",
      submittedBy: "stu1",
      assignedTo: null,
      populate: jest.fn().mockResolvedValue(true),
      toObject: () => ({ _id: "c1", ticketNumber: "SC-20261208-ABCD1234", submittedBy: "stu1", aiSuggestion: {} }),
    };
    Complaint.findOne.mockResolvedValue(doc);
    ComplaintComment.find.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          lean: jest.fn().mockResolvedValue([{ message: "Public reply", visibility: "public" }]),
        }),
      }),
    });

    const res = await request(app)
      .get("/api/complaints/SC-20261208-ABCD1234")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(ComplaintComment.find).toHaveBeenCalledWith({ complaintId: "c1", visibility: "public" });
    expect(res.body.complaint.aiSuggestion).toBeUndefined();
  });

  test("Admin can accept AI suggestion and update official category/priority", async () => {
    const token = authAs("admin1", "admin");
    const doc = {
      _id: "c1",
      ticketNumber: "SC-20261208-ABCD1234",
      category: "Other",
      priority: "normal",
      status: "Submitted",
      aiSuggestion: {
        category: "IT/Network",
        priority: "high",
        departmentId: "d1",
        reviewAction: "pending",
      },
      save: jest.fn().mockResolvedValue(true),
    };
    Complaint.findOne.mockResolvedValue(doc);

    const res = await request(app)
      .patch("/api/admin/complaints/SC-20261208-ABCD1234/ai-suggestion")
      .set("Authorization", `Bearer ${token}`)
      .send({ action: "accept" });

    expect(res.status).toBe(200);
    expect(doc.category).toBe("IT/Network");
    expect(doc.priority).toBe("high");
    expect(doc.aiSuggestion.reviewAction).toBe("accepted");
    expect(doc.aiSuggestion.reviewedBy).toBe("admin1");
    expect(ComplaintStatusHistory.create).toHaveBeenCalled();
  });

  test("Invalid status transition is rejected with 400", async () => {
    const token = authAs("admin1", "admin");
    Complaint.findOne.mockResolvedValue({
      _id: "c1",
      ticketNumber: "SC-20261208-ABCD1234",
      submittedBy: "stu1",
      status: "Submitted",
    });

    const res = await request(app)
      .patch("/api/admin/complaints/SC-20261208-ABCD1234/status")
      .set("Authorization", `Bearer ${token}`)
      .send({ status: "Closed" });

    expect(res.status).toBe(400);
  });
});
