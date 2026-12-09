const mongoose = require("mongoose");

const aiSuggestionSchema = new mongoose.Schema(
  {
    category: String,
    departmentName: String,
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    priority: { type: String, enum: ["low", "normal", "high", "urgent"] },
    confidence: Number,
    summary: String,
    reason: String,
    safetyFlag: { type: Boolean, default: false },
    provider: String,
    model: String,
    generatedAt: Date,
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    reviewAction: { type: String, enum: ["pending", "accepted", "edited", "ignored"], default: "pending" },
    reviewedAt: { type: Date, default: null },
  },
  { _id: false }
);

const attachmentSchema = new mongoose.Schema(
  {
    filename: { type: String, required: true },
    originalName: { type: String, required: true },
    mimeType: String,
    size: Number,
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    ticketNumber: { type: String, required: true, unique: true, index: true },
    submittedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    submitterRole: { type: String, enum: ["student", "teacher", "admin"], required: true },
    category: {
      type: String,
      enum: [
        "Classroom/Lab",
        "IT/Network",
        "Library",
        "Accounts",
        "Cleanliness",
        "Facilities",
        "Academic",
        "Other",
      ],
      default: "Other",
    },
    subject: { type: String, required: true, trim: true, maxlength: 200 },
    description: { type: String, required: true, trim: true, maxlength: 4000 },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: "Department", default: null },
    location: { type: String, trim: true, maxlength: 150, default: "" },
    attachments: [attachmentSchema],
    priority: { type: String, enum: ["low", "normal", "high", "urgent"], default: "normal" },
    status: {
      type: String,
      enum: ["Submitted", "Under Review", "Assigned", "In Progress", "Resolved", "Closed", "Reopened", "Rejected"],
      default: "Submitted",
      index: true,
    },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null, index: true },
    resolutionNote: { type: String, trim: true, maxlength: 1000, default: "" },
    resolvedAt: { type: Date, default: null },
    aiSuggestion: { type: aiSuggestionSchema, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Complaint", complaintSchema);
