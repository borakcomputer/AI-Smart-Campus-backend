const KnowledgeDocument = require("../models/KnowledgeDocument");
const KnowledgeChunk = require("../models/KnowledgeChunk");
const asyncHandler = require("../utils/asyncHandler");
const { reindexDocument } = require("../services/retrievalService");
const { logAction } = require("../services/audit");

const ALLOWED_FIELDS = [
  "title",
  "content",
  "category",
  "departmentId",
  "language",
  "sourceType",
  "sourceReference",
  "effectiveFrom",
  "effectiveTo",
  "tags",
];

function pickFields(body) {
  const out = {};
  for (const key of ALLOWED_FIELDS) {
    if (body[key] !== undefined) out[key] = body[key];
  }
  if (typeof out.tags === "string") {
    out.tags = out.tags.split(",").map((t) => t.trim()).filter(Boolean);
  }
  if (out.departmentId === "") out.departmentId = null;
  if (out.effectiveFrom === "") out.effectiveFrom = null;
  if (out.effectiveTo === "") out.effectiveTo = null;
  return out;
}

// POST /api/admin/knowledge
exports.create = asyncHandler(async (req, res) => {
  const data = pickFields(req.body);
  if (!data.title || !data.content || !data.sourceReference) {
    return res.status(400).json({ message: "Title, content, and sourceReference are required" });
  }
  const initialStatus = ["draft", "pending", "approved"].includes(req.body.status) ? req.body.status : "draft";
  const doc = new KnowledgeDocument({
    ...data,
    status: initialStatus,
    createdBy: req.user._id,
    approvedBy: initialStatus === "approved" ? req.user._id : null,
    approvedAt: initialStatus === "approved" ? new Date() : null,
    auditLogs: [
      {
        action: initialStatus === "approved" ? "created_and_approved" : "created",
        by: req.user._id,
        note: req.body.note || `Created as ${initialStatus}`,
        version: 1,
      },
    ],
  });
  await doc.save();
  if (doc.status === "approved") await reindexDocument(doc);
  res.status(201).json(doc);
});

// GET /api/admin/knowledge?status=&category=&q=
exports.list = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.status) filter.status = req.query.status;
  if (req.query.category) filter.category = req.query.category;
  if (req.query.q) {
    const regex = new RegExp(req.query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [{ title: regex }, { content: regex }, { tags: regex }, { sourceReference: regex }];
  }
  const docs = await KnowledgeDocument.find(filter)
    .populate("createdBy", "name email")
    .populate("approvedBy", "name email")
    .populate("departmentId", "name code")
    .sort({ updatedAt: -1 });
  res.json(docs);
});

// GET /api/admin/knowledge/:id
exports.get = asyncHandler(async (req, res) => {
  const doc = await KnowledgeDocument.findById(req.params.id)
    .populate("createdBy", "name email")
    .populate("approvedBy", "name email")
    .populate("departmentId", "name code")
    .populate("auditLogs.by", "name role");
  if (!doc) return res.status(404).json({ message: "Knowledge document not found" });
  const chunkCount = await KnowledgeChunk.countDocuments({ documentId: doc._id });
  res.json({ ...doc.toObject(), chunkCount });
});

// PUT /api/admin/knowledge/:id
exports.update = asyncHandler(async (req, res) => {
  const doc = await KnowledgeDocument.findById(req.params.id);
  if (!doc) return res.status(404).json({ message: "Knowledge document not found" });

  const updates = pickFields(req.body);
  Object.assign(doc, updates);
  doc.version += 1;
  if (["draft", "pending", "approved", "archived"].includes(req.body.status)) {
    doc.status = req.body.status;
    if (req.body.status === "approved") {
      doc.approvedBy = req.user._id;
      doc.approvedAt = new Date();
    }
  }
  doc.auditLogs.push({
    action: "updated",
    by: req.user._id,
    note: req.body.note || "Document content updated",
    version: doc.version,
  });
  await doc.save();
  await reindexDocument(doc);
  await logAction({ req, action: `knowledge.${status}`, entity: "KnowledgeDocument", entityId: doc._id });
  res.json(doc);
});

// PATCH /api/admin/knowledge/:id/status
exports.updateStatus = asyncHandler(async (req, res) => {
  const { status, note } = req.body;
  if (!["draft", "pending", "approved", "archived"].includes(status)) {
    return res.status(400).json({ message: "Invalid status value" });
  }
  const doc = await KnowledgeDocument.findById(req.params.id);
  if (!doc) return res.status(404).json({ message: "Knowledge document not found" });

  const oldStatus = doc.status;
  doc.status = status;
  if (status === "approved") {
    doc.approvedBy = req.user._id;
    doc.approvedAt = new Date();
  }
  doc.auditLogs.push({
    action: `status_${status}`,
    by: req.user._id,
    note: note || `Changed status from ${oldStatus} to ${status}`,
    version: doc.version,
  });
  await doc.save();
  await reindexDocument(doc);
  await logAction({ req, action: `knowledge.${status}`, entity: "KnowledgeDocument", entityId: doc._id });
  res.json(doc);
});

// POST /api/admin/knowledge/:id/reindex
exports.reindex = asyncHandler(async (req, res) => {
  const doc = await KnowledgeDocument.findById(req.params.id);
  if (!doc) return res.status(404).json({ message: "Knowledge document not found" });
  const chunks = await reindexDocument(doc);
  doc.auditLogs.push({
    action: "reindexed",
    by: req.user._id,
    note: `Indexed ${chunks} chunk(s)`,
    version: doc.version,
  });
  await doc.save();
  res.json({ message: `Reindexed ${chunks} chunk(s)`, chunks });
});

// DELETE /api/admin/knowledge/:id
exports.remove = asyncHandler(async (req, res) => {
  const doc = await KnowledgeDocument.findById(req.params.id);
  if (!doc) return res.status(404).json({ message: "Knowledge document not found" });
  await KnowledgeChunk.deleteMany({ documentId: doc._id });
  await doc.deleteOne();
  res.json({ message: "Deleted" });
});
