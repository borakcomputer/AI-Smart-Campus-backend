const Department = require("../models/Department");
const { classifyComplaint } = require("./aiProvider");

const DUPLICATE_COOLDOWN_MS = 30 * 1000;

async function classifyAndStoreSuggestion(complaint, options = {}) {
  if (!complaint) return null;

  if (
    !options.force &&
    complaint.aiSuggestion?.generatedAt &&
    Date.now() - new Date(complaint.aiSuggestion.generatedAt).getTime() < DUPLICATE_COOLDOWN_MS
  ) {
    return { suggestion: complaint.aiSuggestion, cached: true };
  }

  const departments = await Department.find().select("name code").lean();
  const combinedText = `${complaint.subject}\n${complaint.description}\nLocation: ${complaint.location || "N/A"}`;
  const result = await classifyComplaint(combinedText, { departments });

  complaint.aiSuggestion = {
    category: result.suggestedCategory,
    departmentName: result.suggestedDepartment,
    departmentId: result.suggestedDepartmentId || null,
    priority: result.suggestedPriority,
    confidence: result.confidence,
    summary: result.shortSummary,
    reason: result.reason,
    safetyFlag: Boolean(result.safetyFlag),
    provider: result.provider,
    model: result.model,
    generatedAt: new Date(),
    reviewedBy: null,
    reviewAction: "pending",
    reviewedAt: null,
  };

  await complaint.save();
  return { suggestion: complaint.aiSuggestion, cached: false };
}

module.exports = { classifyAndStoreSuggestion };
