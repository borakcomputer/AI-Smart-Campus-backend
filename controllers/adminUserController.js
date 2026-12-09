const User = require("../models/User");
const AuditLog = require("../models/AuditLog");
const asyncHandler = require("../utils/asyncHandler");
const { logAction } = require("../services/audit");

// GET /api/admin/users?role=&q=
exports.listUsers = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.role && ["admin", "teacher", "student"].includes(req.query.role)) {
    filter.role = req.query.role;
  }
  if (req.query.q) {
    const regex = new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ name: regex }, { email: regex }];
  }
  const users = await User.find(filter).select("-password").sort({ createdAt: -1 }).lean();
  res.json(users);
});

// PATCH /api/admin/users/:id/role
exports.updateRole = asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot change your own role" });
  }
  const { role } = req.body;
  if (!["admin", "teacher", "student"].includes(role)) {
    return res.status(400).json({ message: "Invalid role" });
  }
  const user = await User.findById(req.params.id).select("-password");
  if (!user) return res.status(404).json({ message: "User not found" });

  const from = user.role;
  user.role = role;
  await user.save();

  await logAction({ req, action: "user.role_changed", entity: "User", entityId: user._id, meta: { from, to: role } });
  res.json(user);
});

// PATCH /api/admin/users/:id/active
exports.setActive = asyncHandler(async (req, res) => {
  if (String(req.params.id) === String(req.user._id)) {
    return res.status(400).json({ message: "You cannot deactivate your own account" });
  }
  const isActive = Boolean(req.body.isActive);
  const user = await User.findByIdAndUpdate(
    req.params.id,
    { $set: { isActive } },
    { new: true, runValidators: true }
  ).select("-password");
  if (!user) return res.status(404).json({ message: "User not found" });

  await logAction({ req, action: isActive ? "user.activated" : "user.deactivated", entity: "User", entityId: user._id });
  res.json(user);
});

// GET /api/admin/audit-logs?action=
exports.listAuditLogs = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.action) {
    filter.action = new RegExp(req.query.action.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
  }
  const logs = await AuditLog.find(filter)
    .populate("actor", "name email role")
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
  res.json(logs);
});
