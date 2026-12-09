const mongoose = require("mongoose");

const auditLogSchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    at: { type: Date, default: Date.now },
    note: String,
    version: Number,
  },
  { _id: false }
);

const knowledgeDocumentSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, required: true, trim: true, maxlength: 15000 },
    category: {
      type: String,
      enum: [
        "General",
        "Admission",
        "Department & Course",
        "Exam & Result",
        "Attendance & Routine",
        "Notice & Calendar",
        "FAQ",
        "Rules & Policy",
      ],
      default: "General",
    },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    language: { type: String, enum: ["bn", "en", "both"], default: "both" },
    sourceType: {
      type: String,
      enum: ["notice", "policy", "faq", "calendar", "handbook", "department", "other"],
      default: "policy",
    },
    sourceReference: { type: String, required: true, trim: true, maxlength: 200 },
    effectiveFrom: { type: Date, default: null },
    effectiveTo: { type: Date, default: null },
    status: {
      type: String,
      enum: ["draft", "pending", "approved", "archived"],
      default: "draft",
      index: true,
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    approvedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    approvedAt: { type: Date, default: null },
    version: { type: Number, default: 1 },
    tags: [{ type: String, trim: true }],
    auditLogs: [auditLogSchema],
  },
  { timestamps: true }
);

knowledgeDocumentSchema.index(
  { title: "text", content: "text", tags: "text" },
  { default_language: "none", language_override: "textIndexLanguage" }
);

module.exports = mongoose.model("KnowledgeDocument", knowledgeDocumentSchema);
