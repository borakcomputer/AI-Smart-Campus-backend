const mongoose = require("mongoose");

// Append-only security & activity audit log. Never store passwords or tokens in meta.
const auditSchema = new mongoose.Schema(
  {
    actor: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    action: { type: String, required: true, maxlength: 80, index: true },
    entity: { type: String, maxlength: 60 },
    entityId: { type: String, maxlength: 60 },
    ip: { type: String, maxlength: 64 },
    userAgent: { type: String, maxlength: 200 },
    meta: mongoose.Schema.Types.Mixed,
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

auditSchema.index({ createdAt: -1 });

module.exports = mongoose.model("AuditLog", auditSchema);
