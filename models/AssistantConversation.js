const mongoose = require("mongoose");

const sourceRefSchema = new mongoose.Schema(
  {
    documentId: { type: mongoose.Schema.Types.ObjectId, ref: "KnowledgeDocument" },
    title: String,
    sourceReference: String,
    category: String,
    approvedAt: Date,
  },
  { _id: false }
);

const messageSchema = new mongoose.Schema(
  {
    role: { type: String, enum: ["user", "assistant"], required: true },
    content: { type: String, required: true, maxlength: 8000 },
    sources: [sourceRefSchema],
    fallback: { type: Boolean, default: false },
    provider: String,
    createdAt: { type: Date, default: Date.now },
  },
  { _id: true }
);

const assistantConversationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    title: { type: String, default: "New Chat", trim: true, maxlength: 140 },
    messages: [messageSchema],
  },
  { timestamps: true }
);

module.exports = mongoose.model("AssistantConversation", assistantConversationSchema);
