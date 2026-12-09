const AssistantConversation = require("../models/AssistantConversation");
const AssistantFeedback = require("../models/AssistantFeedback");
const Student = require("../models/Student");
const Teacher = require("../models/Teacher");
const asyncHandler = require("../utils/asyncHandler");
const { retrieveApprovedKnowledge } = require("../services/retrievalService");
const { generateAnswer, classifyComplaint } = require("../services/aiProvider");
const Department = require("../models/Department");

const MAX_QUESTION_LENGTH = 1000;

// POST /api/assistant/chat
exports.chat = asyncHandler(async (req, res) => {
  const question = String(req.body.message || req.body.question || "").trim();
  if (!question) return res.status(400).json({ message: "Question message is required" });
  if (question.length > MAX_QUESTION_LENGTH) {
    return res.status(400).json({ message: `Question must be ${MAX_QUESTION_LENGTH} characters or less` });
  }

  let conversation = null;
  if (req.body.conversationId) {
    conversation = await AssistantConversation.findById(req.body.conversationId);
    if (!conversation) return res.status(404).json({ message: "Conversation not found" });
    if (String(conversation.userId) !== String(req.user._id)) {
      return res.status(403).json({ message: "Access denied" });
    }
  } else {
    conversation = new AssistantConversation({
      userId: req.user._id,
      title: question.slice(0, 80),
      messages: [],
    });
  }

  let departmentId = null;
  if (req.user.role === "student") {
    const s = await Student.findOne({ user: req.user._id }).select("department").lean();
    departmentId = s?.department || null;
  } else if (req.user.role === "teacher") {
    const t = await Teacher.findOne({ user: req.user._id }).select("department").lean();
    departmentId = t?.department || null;
  }

  const contextDocs = await retrieveApprovedKnowledge(question, {
    departmentId,
    role: req.user.role,
    limit: 5,
  });
  const aiResult = await generateAnswer(question, contextDocs, {
    role: req.user.role,
    history: conversation.messages,
  });

  conversation.messages.push({ role: "user", content: question });
  conversation.messages.push({
    role: "assistant",
    content: aiResult.answer,
    sources: aiResult.sources || [],
    fallback: Boolean(aiResult.fallback),
    provider: aiResult.provider,
  });

  await conversation.save();
  const assistantMsg = conversation.messages[conversation.messages.length - 1];

  res.json({
    conversationId: conversation._id,
    title: conversation.title,
    message: assistantMsg,
    sources: assistantMsg.sources,
    fallback: assistantMsg.fallback,
    provider: aiResult.provider,
  });
});

// GET /api/assistant/conversations
exports.listConversations = asyncHandler(async (req, res) => {
  const list = await AssistantConversation.find({ userId: req.user._id })
    .select("title updatedAt createdAt messages")
    .sort({ updatedAt: -1 })
    .limit(50)
    .lean();
  res.json(
    list.map((c) => ({
      _id: c._id,
      title: c.title,
      messageCount: c.messages?.length || 0,
      updatedAt: c.updatedAt,
      createdAt: c.createdAt,
    }))
  );
});

// GET /api/assistant/conversations/:id
exports.getConversation = asyncHandler(async (req, res) => {
  const conv = await AssistantConversation.findById(req.params.id).lean();
  if (!conv) return res.status(404).json({ message: "Conversation not found" });
  if (String(conv.userId) !== String(req.user._id)) {
    return res.status(403).json({ message: "Access denied" });
  }
  const feedbacks = await AssistantFeedback.find({
    userId: req.user._id,
    conversationId: conv._id,
  }).lean();
  const feedbackMap = Object.fromEntries(feedbacks.map((f) => [String(f.messageId), f.rating]));
  res.json({ ...conv, feedbackMap });
});

// DELETE /api/assistant/conversations/:id
exports.deleteConversation = asyncHandler(async (req, res) => {
  const conv = await AssistantConversation.findById(req.params.id);
  if (!conv) return res.status(404).json({ message: "Conversation not found" });
  if (String(conv.userId) !== String(req.user._id)) {
    return res.status(403).json({ message: "Access denied" });
  }
  await AssistantFeedback.deleteMany({ conversationId: conv._id });
  await conv.deleteOne();
  res.json({ message: "Conversation deleted" });
});

// POST /api/assistant/feedback
exports.submitFeedback = asyncHandler(async (req, res) => {
  const { conversationId, messageId, rating, comment = "" } = req.body;
  if (!conversationId || !messageId || !["up", "down"].includes(rating)) {
    return res.status(400).json({ message: "conversationId, messageId, and rating (up/down) are required" });
  }
  const conv = await AssistantConversation.findById(conversationId);
  if (!conv) return res.status(404).json({ message: "Conversation not found" });
  if (String(conv.userId) !== String(req.user._id)) {
    return res.status(403).json({ message: "Access denied" });
  }
  const msgExists = conv.messages.id(messageId);
  if (!msgExists) return res.status(404).json({ message: "Message not found in conversation" });

  const feedback = await AssistantFeedback.findOneAndUpdate(
    { userId: req.user._id, conversationId, messageId },
    { rating, comment: String(comment).slice(0, 500) },
    { upsert: true, new: true, runValidators: true }
  );
  res.json(feedback);
});

// POST /api/assistant/suggest-category
exports.suggestCategory = asyncHandler(async (req, res) => {
  const subject = String(req.body.subject || "").trim();
  const description = String(req.body.description || req.body.details || "").trim();
  const location = String(req.body.location || "").trim();
  if (!subject && !description) {
    return res.status(400).json({ message: "Subject or description is required" });
  }
  const departments = typeof Department.find === "function"
    ? await Department.find().select("name code").lean()
    : [];
  const text = `${subject}\n${description}${location ? `\nLocation: ${location}` : ""}`;
  const suggestion = await classifyComplaint(text, { departments });
  res.json(suggestion);
});
