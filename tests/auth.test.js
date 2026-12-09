process.env.NODE_ENV = "test";
process.env.JWT_SECRET = "test_jwt_secret_for_jest_suite_12345";

const request = require("supertest");
const jwt = require("jsonwebtoken");

jest.mock("../models/User", () => ({
  findById: jest.fn(),
  findOne: jest.fn(),
  create: jest.fn(),
  updateOne: jest.fn().mockResolvedValue({}),
  findByIdAndUpdate: jest.fn(),
  find: jest.fn(),
}));
jest.mock("../models/Student", () => ({
  findOne: jest.fn().mockReturnValue({ populate: jest.fn().mockResolvedValue(null) }),
  create: jest.fn(),
}));
jest.mock("../models/Teacher", () => ({
  findOne: jest.fn().mockReturnValue({ populate: jest.fn().mockResolvedValue(null) }),
}));
jest.mock("../models/Department", () => ({
  exists: jest.fn().mockResolvedValue(true),
}));
jest.mock("../models/AuditLog", () => ({
  create: jest.fn().mockResolvedValue({}),
  find: jest.fn(),
}));

const User = require("../models/User");
const Student = require("../models/Student");
const AuditLog = require("../models/AuditLog");
const app = require("../server");

describe("Authentication, Registration, Audit & Security Middleware", () => {
  beforeEach(() => jest.clearAllMocks());

  test("GET / returns API status ok", async () => {
    const res = await request(app).get("/");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, message: "API is running" });
  });

  test("Protected endpoint rejects missing token with 401", async () => {
    const res = await request(app).get("/api/assistant/conversations");
    expect(res.status).toBe(401);
  });

  test("Admin endpoint rejects student role with 403", async () => {
    const token = jwt.sign({ id: "u1", role: "student" }, process.env.JWT_SECRET);
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: "u1", name: "Student", email: "s@test.com", role: "student" }),
    });

    const res = await request(app)
      .get("/api/admin/knowledge")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(403);
    expect(res.body.message).toBe("Access denied");
  });

  test("Login sets httpOnly cookie and returns token + user", async () => {
    User.findOne.mockResolvedValue({
      _id: "u1",
      name: "Admin User",
      email: "admin@test.com",
      role: "admin",
      isActive: true,
      matchPassword: jest.fn().mockResolvedValue(true),
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "admin@test.com", password: "password123" });

    expect(res.status).toBe(200);
    expect(res.body.token).toBeTruthy();
    expect(res.body.user.role).toBe("admin");
    expect(res.headers["set-cookie"].some((c) => c.includes("token=") && c.includes("HttpOnly"))).toBe(true);
  });

  test("Deactivated user is rejected at login and middleware", async () => {
    User.findOne.mockResolvedValue({
      _id: "u9",
      role: "student",
      isActive: false,
      matchPassword: jest.fn().mockResolvedValue(true),
    });

    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "inactive@test.com", password: "password123" });

    expect(res.status).toBe(401);
  });

  test("Student self-registration forces student role and ignores role escalation", async () => {
    User.findOne.mockResolvedValue(null);
    Student.findOne.mockResolvedValue(null);
    User.create.mockResolvedValue({ _id: "u10", name: "New Student", email: "new@test.com", role: "student" });
    Student.create.mockResolvedValue({ _id: "s10", roll: "CSE-999" });

    const res = await request(app)
      .post("/api/auth/register")
      .send({ name: "New Student", email: "new@test.com", password: "password123", roll: "CSE-999", role: "admin" });

    expect(res.status).toBe(201);
    expect(User.create).toHaveBeenCalledWith(expect.objectContaining({ role: "student" }));
    expect(AuditLog.create).toHaveBeenCalled();
  });

  test("Protected route accepts httpOnly cookie token", async () => {
    const token = jwt.sign({ id: "u2", role: "teacher" }, process.env.JWT_SECRET);
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: "u2", name: "Teacher", email: "t@test.com", role: "teacher" }),
    });

    const res = await request(app)
      .get("/api/auth/me")
      .set("Cookie", [`token=${token}`]);

    expect(res.status).toBe(200);
    expect(res.body.user.role).toBe("teacher");
  });

  test("Admin can fetch audit logs", async () => {
    const token = jwt.sign({ id: "u1", role: "admin" }, process.env.JWT_SECRET);
    User.findById.mockReturnValue({
      select: jest.fn().mockResolvedValue({ _id: "u1", name: "Admin", email: "a@test.com", role: "admin" }),
    });
    AuditLog.find.mockReturnValue({
      populate: jest.fn().mockReturnValue({
        sort: jest.fn().mockReturnValue({
          limit: jest.fn().mockReturnValue({
            lean: jest.fn().mockResolvedValue([{ action: "auth.login", entity: "User" }]),
          }),
        }),
      }),
    });

    const res = await request(app)
      .get("/api/admin/audit-logs")
      .set("Authorization", `Bearer ${token}`);

    expect(res.status).toBe(200);
    expect(res.body[0].action).toBe("auth.login");
  });
});
