const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const User = require("../models/User");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const Department = require("../models/Department");
const asyncHandler = require("../utils/asyncHandler");
const { logAction } = require("../services/audit");

const sign = (user) =>
  jwt.sign({ id: user._id, role: user.role }, process.env.JWT_SECRET, { expiresIn: process.env.JWT_EXPIRES_IN || "7d" });

// POST /api/auth/register (public student self-registration; role is always forced to "student")
exports.register = asyncHandler(async (req, res) => {
  const name = String(req.body.name || "").trim();
  const email = String(req.body.email || "").trim().toLowerCase();
  const password = String(req.body.password || "");
  const roll = String(req.body.roll || req.body.studentId || "").trim();
  let department = req.body.department ? String(req.body.department).trim() : undefined;
  const semester = req.body.semester ? Number(req.body.semester) : 1;
  const phone = String(req.body.phone || req.body.contactPhone || "").trim();
  const address = String(req.body.address || "").trim();

  if (!name || name.length < 2) return res.status(400).json({ message: "Valid name is required" });
  if (!email) return res.status(400).json({ message: "Email is required" });
  if (password.length < 6) return res.status(400).json({ message: "Password must be at least 6 characters" });
  if (!roll) return res.status(400).json({ message: "Roll / Student ID is required" });
  if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
    return res.status(400).json({ message: "Semester must be between 1 and 8" });
  }

  if (await User.findOne({ email })) return res.status(409).json({ message: "Email already registered" });
  if (await Student.findOne({ roll })) return res.status(409).json({ message: "Roll / Student ID already registered" });
  if (department) {
    if (mongoose.Types.ObjectId.isValid(department)) {
      if (!(await Department.exists({ _id: department }))) {
        return res.status(400).json({ message: "Selected department not found" });
      }
    } else if (typeof Department.findOne === "function") {
      const safe = department.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      const matched = await Department.findOne({
        $or: [{ code: new RegExp(`^${safe}$`, "i") }, { name: new RegExp(safe, "i") }],
      }).select("_id");
      department = matched ? matched._id : undefined;
    } else {
      department = undefined;
    }
  }

  const user = await User.create({ name, email, password, role: "student" });
  try {
    const profile = await Student.create({
      user: user._id,
      roll,
      department: department || undefined,
      semester: Number.isNaN(semester) ? 1 : semester,
      phone,
      address,
    });
    await logAction({ req, actor: user._id, action: "auth.register", entity: "User", entityId: user._id });
    res.status(201).json({
      message: "Registration successful",
      user: { id: user._id, name: user.name, email: user.email, role: user.role },
      profile,
    });
  } catch (err) {
    await User.findByIdAndDelete(user._id).catch(() => {});
    throw err;
  }
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ message: "Email and password required" });
  const user = await User.findOne({ email: String(email).toLowerCase() });
  if (!user || user.isActive === false || !(await user.matchPassword(password)))
    return res.status(401).json({ message: "Wrong email or password" });
  if (typeof User.updateOne === "function") {
    await User.updateOne({ _id: user._id }, { $set: { lastLoginAt: new Date() } }).catch(() => {});
  }
  const token = sign(user);
  res.cookie("token", token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  });
  await logAction({ req, actor: user._id, action: "auth.login", entity: "User", entityId: user._id });
  res.json({ token, user: { id: user._id, name: user.name, email: user.email, role: user.role } });
});

// POST /api/auth/logout
exports.logout = (req, res) => {
  res.clearCookie("token", { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" });
  res.json({ message: "Logged out" });
};

// GET /api/auth/me
exports.me = asyncHandler(async (req, res) => {
  let profile = null;
  if (req.user.role === "student") profile = await Student.findOne({ user: req.user._id }).populate("department");
  if (req.user.role === "teacher") profile = await Teacher.findOne({ user: req.user._id }).populate("department");
  res.json({ user: req.user, profile });
});

// PUT /api/auth/me (update own profile fields)
exports.updateMe = asyncHandler(async (req, res) => {
  const { name, phone, address, semester, department } = req.body;
  const user = await User.findById(req.user._id).select("-password");
  if (!user) return res.status(404).json({ message: "User not found" });

  if (name && String(name).trim().length >= 2) {
    user.name = String(name).trim();
    await user.save();
  }

  let profile = null;
  const profileUpdates = {};
  if (phone !== undefined) profileUpdates.phone = String(phone).trim();
  if (department !== undefined) {
    if (department && !(await Department.exists({ _id: department }))) {
      return res.status(400).json({ message: "Selected department not found" });
    }
    profileUpdates.department = department || null;
  }

  if (user.role === "student") {
    if (address !== undefined) profileUpdates.address = String(address).trim();
    if (semester !== undefined) {
      const semesterNumber = Number(semester);
      if (!Number.isInteger(semesterNumber) || semesterNumber < 1 || semesterNumber > 8) {
        return res.status(400).json({ message: "Semester must be between 1 and 8" });
      }
      profileUpdates.semester = semesterNumber;
    }
    profile = await Student.findOneAndUpdate({ user: user._id }, { $set: profileUpdates }, { new: true }).populate("department");
  } else if (user.role === "teacher") {
    profile = await Teacher.findOneAndUpdate({ user: user._id }, { $set: profileUpdates }, { new: true }).populate("department");
  }

  await logAction({ req, actor: user._id, action: "auth.profile_updated", entity: "User", entityId: user._id });
  res.json({ user, profile });
});

// PUT /api/auth/change-password
exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id);
  if (!(await user.matchPassword(currentPassword || ""))) return res.status(400).json({ message: "Current password is wrong" });
  if (!newPassword || newPassword.length < 6) return res.status(400).json({ message: "New password must be 6+ characters" });
  user.password = newPassword;
  await user.save();
  await logAction({ req, actor: user._id, action: "auth.password_changed", entity: "User", entityId: user._id });
  res.json({ message: "Password changed" });
});
