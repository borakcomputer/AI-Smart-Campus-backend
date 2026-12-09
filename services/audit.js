const AuditLog = require("../models/AuditLog");

// Audit logging must never break the primary request flow
async function logAction({ req, actor, action, entity, entityId, meta }) {
  try {
    await AuditLog.create({
      actor: actor || req?.user?._id || null,
      action,
      entity,
      entityId: entityId ? String(entityId) : undefined,
      ip: req?.ip,
      userAgent: req?.get ? (req.get("user-agent") || "").slice(0, 200) : undefined,
      meta,
    });
  } catch (err) {
    if (process.env.NODE_ENV !== "test") console.error("Audit log failed:", err.message);
  }
}

module.exports = { logAction };
