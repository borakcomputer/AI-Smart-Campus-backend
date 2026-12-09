const crypto = require("crypto");
const path = require("path");
const fs = require("fs");
const mongoose = require("mongoose");
const Complaint = require("../models/Complaint");
const ComplaintStatusHistory = require("../models/ComplaintStatusHistory");
const ComplaintComment = require("../models/ComplaintComment");
const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");
const { classifyAndStoreSuggestion } = require("../services/complaintClassifier");
const { UPLOAD_DIR } = require("../middleware/upload");
const { logAction } = require("../services/audit");

const VALID_CATEGORIES = [
  "Classroom/Lab",
  "IT/Network",
  "Library",
  "Accounts",
  "Cleanliness",
  "Facilities",
  "Academic",
  "Other",
];

const VALID_TRANSITIONS = {
  Submitted: ["Under Review", "Assigned", "In Progress", "Rejected"],
  "Under Review": ["Assigned", "In Progress", "Resolved", "Rejected"],
  Assigned: ["Under Review", "In Progress", "Resolved", "Rejected"],
  "In Progress": ["Assigned", "Resolved", "Rejected"],
  Resolved: ["Closed", "Reopened", "In Progress"],
  Closed: ["Reopened"],
  Reopened: ["Under Review", "Assigned", "In Progress", "Resolved", "Rejected"],
  Rejected: ["Reopened"],
};

function generateTicketNumber() {
  const datePart = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const randPart = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `SC-${datePart}-${randPart}`;
}

async function findByIdOrTicket(idOrTicket) {
  if (mongoose.Types.ObjectId.isValid(idOrTicket)) {
    const byId = await Complaint.findById(idOrTicket);
    if (byId) return byId;
  }
  return Complaint.findOne({ ticketNumber: idOrTicket });
}

function getAccessFlags(complaint, user) {
  const uid = String(user._id);
  const isAdmin = user.role === "admin";
  const isOwner = String(complaint.submittedBy?._id || complaint.submittedBy) === uid;
  const isAssignee = Boolean(
    complaint.assignedTo && String(complaint.assignedTo?._id || complaint.assignedTo) === uid
  );
  return { isAdmin, isOwner, isAssignee, canView: isAdmin || isOwner || isAssignee };
}

// POST /api/complaints
exports.submit = asyncHandler(async (req, res) => {
  const subject = String(req.body.subject || "").trim();
  const description = String(req.body.description || "").trim();
  if (!subject || !description) {
    return res.status(400).json({ message: "Subject and description are required" });
  }

  const category = VALID_CATEGORIES.includes(req.body.category) ? req.body.category : "Other";
  const departmentId =
    req.body.departmentId && mongoose.Types.ObjectId.isValid(req.body.departmentId)
      ? req.body.departmentId
      : null;

  const attachments = (req.files || []).map((f) => ({
    filename: f.filename,
    originalName: f.originalname,
    mimeType: f.mimetype,
    size: f.size,
  }));

  let ticketNumber = generateTicketNumber();
  while (await Complaint.exists({ ticketNumber })) {
    ticketNumber = generateTicketNumber();
  }

  const complaint = await Complaint.create({
    ticketNumber,
    submittedBy: req.user._id,
    submitterRole: req.user.role,
    category,
    subject,
    description,
    departmentId,
    location: String(req.body.location || "").trim().slice(0, 150),
    attachments,
    priority: "normal",
    status: "Submitted",
  });

  await ComplaintStatusHistory.create({
    complaintId: complaint._id,
    oldStatus: null,
    newStatus: "Submitted",
    changedBy: req.user._id,
    note: "Complaint submitted",
  });

  // Non-blocking AI suggestion (never overwrites user/admin official fields or fails submission)
  try {
    await classifyAndStoreSuggestion(complaint);
  } catch (err) {
    console.warn("[Complaint Submit] AI suggestion skipped:", err.message);
  }

  res.status(201).json(complaint);
});

// GET /api/complaints/my
exports.myList = asyncHandler(async (req, res) => {
  const list = await Complaint.find({ submittedBy: req.user._id })
    .populate("departmentId", "name code")
    .populate("assignedTo", "name role")
    .sort({ createdAt: -1 });
  res.json(list);
});

// GET /api/complaints/assigned
exports.assignedList = asyncHandler(async (req, res) => {
  const list = await Complaint.find({ assignedTo: req.user._id })
    .populate("submittedBy", "name email role")
    .populate("departmentId", "name code")
    .sort({ createdAt: -1 });
  res.json(list);
});

// GET /api/complaints/staff-list  (admin only, to pick an assignee)
exports.staffList = asyncHandler(async (req, res) => {
  const staff = await User.find({ role: { $in: ["admin", "teacher"] } })
    .select("name email role")
    .sort({ name: 1 })
    .lean();
  res.json(staff);
});

// GET /api/complaints/:ticketNumber
exports.detail = asyncHandler(async (req, res) => {
  const doc = await findByIdOrTicket(req.params.ticketNumber);
  if (!doc) return res.status(404).json({ message: "Complaint not found" });

  const { isAdmin, isAssignee, canView } = getAccessFlags(doc, req.user);
  if (!canView) return res.status(403).json({ message: "Access denied" });

  await doc.populate([
    { path: "submittedBy", select: "name email role" },
    { path: "assignedTo", select: "name email role" },
    { path: "departmentId", select: "name code" },
    { path: "aiSuggestion.departmentId", select: "name code" },
    { path: "aiSuggestion.reviewedBy", select: "name role" },
  ]);

  const history = await ComplaintStatusHistory.find({ complaintId: doc._id })
    .populate("changedBy", "name role")
    .sort({ createdAt: 1 })
    .lean();

  const commentFilter =
    isAdmin || isAssignee ? { complaintId: doc._id } : { complaintId: doc._id, visibility: "public" };
  const comments = await ComplaintComment.find(commentFilter)
    .populate("authorId", "name role")
    .sort({ createdAt: 1 })
    .lean();

  const obj = doc.toObject();
  if (!isAdmin && !isAssignee) {
    delete obj.aiSuggestion;
  }

  res.json({ complaint: obj, history, comments });
});

// POST /api/complaints/:id/comments
exports.addComment = asyncHandler(async (req, res) => {
  const doc = await findByIdOrTicket(req.params.id);
  if (!doc) return res.status(404).json({ message: "Complaint not found" });

  const { isAdmin, isAssignee, canView } = getAccessFlags(doc, req.user);
  if (!canView) return res.status(403).json({ message: "Access denied" });

  const message = String(req.body.message || "").trim();
  if (!message) return res.status(400).json({ message: "Comment message is required" });

  const requestedVis = req.body.visibility === "internal" ? "internal" : "public";
  if (requestedVis === "internal" && !isAdmin && !isAssignee) {
    return res.status(403).json({ message: "Only admin or assigned staff can post internal notes" });
  }

  const comment = await ComplaintComment.create({
    complaintId: doc._id,
    authorId: req.user._id,
    message,
    visibility: requestedVis,
  });
  await comment.populate("authorId", "name role");
  res.status(201).json(comment);
});

// PATCH /api/complaints/:id/status  AND  PATCH /api/admin/complaints/:id/status
exports.updateStatus = asyncHandler(async (req, res) => {
  const doc = await findByIdOrTicket(req.params.id);
  if (!doc) return res.status(404).json({ message: "Complaint not found" });

  const { isAdmin, isOwner, isAssignee, canView } = getAccessFlags(doc, req.user);
  if (!canView) return res.status(403).json({ message: "Access denied" });

  const newStatus = String(req.body.status || "").trim();
  const note = String(req.body.note || req.body.resolutionNote || "").trim().slice(0, 500);
  if (!newStatus || !VALID_TRANSITIONS[doc.status]) {
    return res.status(400).json({ message: "Invalid status" });
  }
  if (newStatus === doc.status) {
    return res.status(400).json({ message: "Status is already " + newStatus });
  }
  if (!VALID_TRANSITIONS[doc.status].includes(newStatus)) {
    return res.status(400).json({ message: `Cannot transition from ${doc.status} to ${newStatus}` });
  }

  // Permission enforcement per role
  if (!isAdmin) {
    if (isAssignee && ["In Progress", "Resolved"].includes(newStatus)) {
      // allowed for assigned officer
    } else if (
      isOwner &&
      ((doc.status === "Resolved" && ["Closed", "Reopened"].includes(newStatus)) ||
        (doc.status === "Closed" && newStatus === "Reopened"))
    ) {
      // allowed for submitter
    } else {
      return res.status(403).json({ message: "You do not have permission for this status change" });
    }
  }

  const oldStatus = doc.status;
  doc.status = newStatus;
  if (newStatus === "Resolved") {
    doc.resolvedAt = new Date();
    if (req.body.resolutionNote || note) doc.resolutionNote = String(req.body.resolutionNote || note).slice(0, 1000);
  } else if (newStatus === "Reopened") {
    doc.resolvedAt = null;
  }
  if (isAdmin && req.body.priority && ["low", "normal", "high", "urgent"].includes(req.body.priority)) {
    doc.priority = req.body.priority;
  }

  await doc.save();
  await ComplaintStatusHistory.create({
    complaintId: doc._id,
    oldStatus,
    newStatus,
    changedBy: req.user._id,
    note: note || `Status changed from ${oldStatus} to ${newStatus}`,
  });

  res.json(doc);
});

// GET /api/complaints/:id/attachments/:filename
exports.downloadAttachment = asyncHandler(async (req, res) => {
  const doc = await findByIdOrTicket(req.params.id);
  if (!doc) return res.status(404).json({ message: "Complaint not found" });

  const { canView } = getAccessFlags(doc, req.user);
  if (!canView) return res.status(403).json({ message: "Access denied" });

  const safeName = path.basename(req.params.filename);
  const att = doc.attachments.find((a) => a.filename === safeName);
  if (!att) return res.status(404).json({ message: "Attachment not found" });

  const filePath = path.join(UPLOAD_DIR, safeName);
  if (!fs.existsSync(filePath)) return res.status(404).json({ message: "File missing on server" });
  res.download(filePath, att.originalName);
});

// POST /api/complaints/:id/classify
exports.classify = asyncHandler(async (req, res) => {
  const doc = await findByIdOrTicket(req.params.id);
  if (!doc) return res.status(404).json({ message: "Complaint not found" });

  const { isAdmin, isAssignee } = getAccessFlags(doc, req.user);
  if (!isAdmin && !isAssignee) {
    return res.status(403).json({ message: "Only admin or assigned staff can run classification" });
  }

  const result = await classifyAndStoreSuggestion(doc, { force: Boolean(req.body?.force) });
  res.json({
    ticketNumber: doc.ticketNumber,
    aiSuggestion: result.suggestion,
    cached: result.cached,
  });
});

// ---------------- ADMIN ENDPOINTS ----------------

// GET /api/admin/complaints?category=&status=&priority=&q=
exports.adminList = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.category) filter.category = req.query.category;
  if (req.query.status) filter.status = req.query.status;
  if (req.query.priority) filter.priority = req.query.priority;
  if (req.query.departmentId) filter.departmentId = req.query.departmentId;
  if (req.query.q) {
    const regex = new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ ticketNumber: regex }, { subject: regex }, { description: regex }, { location: regex }];
  }

  const list = await Complaint.find(filter)
    .populate("submittedBy", "name email role")
    .populate("assignedTo", "name email role")
    .populate("departmentId", "name code")
    .populate("aiSuggestion.departmentId", "name code")
    .sort({ createdAt: -1 });
  res.json(list);
});

// PATCH /api/admin/complaints/:id/assign
exports.assign = asyncHandler(async (req, res) => {
  const doc = await findByIdOrTicket(req.params.id);
  if (!doc) return res.status(404).json({ message: "Complaint not found" });

  const { assignedTo, priority, category, departmentId, note } = req.body;
  if (!assignedTo || !mongoose.Types.ObjectId.isValid(assignedTo)) {
    return res.status(400).json({ message: "Valid assignedTo user ID is required" });
  }
  const assignee = await User.findById(assignedTo).select("name role");
  if (!assignee || !["admin", "teacher"].includes(assignee.role)) {
    return res.status(400).json({ message: "Assignee must be an admin or teacher" });
  }

  const oldStatus = doc.status;
  doc.assignedTo = assignee._id;
  if (["Submitted", "Under Review", "Reopened"].includes(doc.status)) {
    doc.status = "Assigned";
  }
  if (priority && ["low", "normal", "high", "urgent"].includes(priority)) doc.priority = priority;
  if (category && VALID_CATEGORIES.includes(category)) doc.category = category;
  if (departmentId !== undefined) {
    doc.departmentId = departmentId && mongoose.Types.ObjectId.isValid(departmentId) ? departmentId : null;
  }

  await doc.save();
  await ComplaintStatusHistory.create({
    complaintId: doc._id,
    oldStatus,
    newStatus: doc.status,
    changedBy: req.user._id,
    note: note || `Assigned to ${assignee.name} (${assignee.role})`,
  });

  await doc.populate("assignedTo", "name email role");
  await logAction({ req, action: "complaint.assigned", entity: "Complaint", entityId: doc._id, meta: { assignedTo: assignee._id } });
  res.json(doc);
});

// GET /api/admin/complaints/:id/ai-suggestion
exports.getAiSuggestion = asyncHandler(async (req, res) => {
  const doc = await findByIdOrTicket(req.params.id);
  if (!doc) return res.status(404).json({ message: "Complaint not found" });
  await doc.populate("aiSuggestion.departmentId", "name code");
  res.json({
    ticketNumber: doc.ticketNumber,
    official: { category: doc.category, departmentId: doc.departmentId, priority: doc.priority },
    aiSuggestion: doc.aiSuggestion,
  });
});

// PATCH /api/admin/complaints/:id/ai-suggestion
exports.reviewAiSuggestion = asyncHandler(async (req, res) => {
  const doc = await findByIdOrTicket(req.params.id);
  if (!doc) return res.status(404).json({ message: "Complaint not found" });
  if (!doc.aiSuggestion) return res.status(400).json({ message: "No AI suggestion exists for this complaint" });

  const { action, category, priority, departmentId } = req.body;
  if (!["accept", "edit", "ignore"].includes(action)) {
    return res.status(400).json({ message: "action must be accept, edit, or ignore" });
  }

  if (action === "accept") {
    if (doc.aiSuggestion.category && VALID_CATEGORIES.includes(doc.aiSuggestion.category)) {
      doc.category = doc.aiSuggestion.category;
    }
    if (doc.aiSuggestion.priority) doc.priority = doc.aiSuggestion.priority;
    if (doc.aiSuggestion.departmentId) doc.departmentId = doc.aiSuggestion.departmentId;
    doc.aiSuggestion.reviewAction = "accepted";
  } else if (action === "edit") {
    if (category && VALID_CATEGORIES.includes(category)) doc.category = category;
    if (priority && ["low", "normal", "high", "urgent"].includes(priority)) doc.priority = priority;
    if (departmentId !== undefined) {
      doc.departmentId = departmentId && mongoose.Types.ObjectId.isValid(departmentId) ? departmentId : null;
    }
    doc.aiSuggestion.reviewAction = "edited";
  } else {
    doc.aiSuggestion.reviewAction = "ignored";
  }

  doc.aiSuggestion.reviewedBy = req.user._id;
  doc.aiSuggestion.reviewedAt = new Date();
  await doc.save();

  await ComplaintStatusHistory.create({
    complaintId: doc._id,
    oldStatus: doc.status,
    newStatus: doc.status,
    changedBy: req.user._id,
    note: `AI suggestion ${doc.aiSuggestion.reviewAction} by admin`,
  });
  await logAction({ req, action: `complaint.ai_${doc.aiSuggestion.reviewAction}`, entity: "Complaint", entityId: doc._id });

  res.json(doc);
});

// GET /api/admin/complaints/reports
exports.reports = asyncHandler(async (req, res) => {
  const all = await Complaint.find().populate("departmentId", "name code").lean();

  const byCategory = {};
  const byStatus = {};
  const byPriorityOpen = { low: 0, normal: 0, high: 0, urgent: 0 };
  const byDepartment = {};
  const monthlyTrend = {};
  const aiReviewStats = { pending: 0, accepted: 0, edited: 0, ignored: 0 };

  let resolvedCount = 0;
  let totalResolutionMs = 0;

  for (const c of all) {
    byCategory[c.category] = (byCategory[c.category] || 0) + 1;
    byStatus[c.status] = (byStatus[c.status] || 0) + 1;

    const isClosedOrResolved = ["Resolved", "Closed", "Rejected"].includes(c.status);
    if (!isClosedOrResolved) {
      byPriorityOpen[c.priority] = (byPriorityOpen[c.priority] || 0) + 1;
    }

    const deptName = c.departmentId?.name || "Unassigned / General";
    if (!byDepartment[deptName]) byDepartment[deptName] = { pending: 0, resolved: 0 };
    if (isClosedOrResolved) byDepartment[deptName].resolved += 1;
    else byDepartment[deptName].pending += 1;

    if (c.resolvedAt && c.createdAt) {
      resolvedCount += 1;
      totalResolutionMs += Math.max(0, new Date(c.resolvedAt) - new Date(c.createdAt));
    }

    const month = new Date(c.createdAt).toISOString().slice(0, 7);
    monthlyTrend[month] = (monthlyTrend[month] || 0) + 1;

    const act = c.aiSuggestion?.reviewAction || "pending";
    if (c.aiSuggestion) aiReviewStats[act] = (aiReviewStats[act] || 0) + 1;
  }

  const avgResolutionHours = resolvedCount
    ? Number((totalResolutionMs / resolvedCount / (1000 * 60 * 60)).toFixed(2))
    : 0;

  res.json({
    total: all.length,
    byCategory,
    byStatus,
    byPriorityOpen,
    byDepartment,
    avgResolutionHours,
    monthlyTrend,
    aiReviewStats,
  });
});
