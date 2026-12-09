const mongoose = require("mongoose");

const assistantFeedbackSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    conversationId: { type: mongoose.Schema.Types.ObjectId, ref: "AssistantConversation", required: true },
    messageId: { type: mongoose.Schema.Types.ObjectId, required: true },
    rating: { type: String, enum: ["up", "down"], required: true },
    comment: { type: String, trim: true, maxlength: 500, default: "" },
  },
  { timestamps: true }
);

assistantFeedbackSchema.index({ userId: 1, conversationId: 1, messageId: 1 }, { unique: true });

module.exports = mongoose.model("AssistantFeedback", assistantFeedbackSchema);
