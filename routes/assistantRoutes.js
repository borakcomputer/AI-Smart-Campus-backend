const r = require("express").Router();
const c = require("../controllers/assistantController");
const { protect } = require("../middleware/auth");
const { assistantLimiter } = require("../middleware/rateLimit");

r.use(protect);

r.post("/chat", assistantLimiter, c.chat);
r.post("/suggest-category", assistantLimiter, c.suggestCategory);
r.get("/conversations", c.listConversations);
r.get("/conversations/:id", c.getConversation);
r.delete("/conversations/:id", c.deleteConversation);
r.post("/feedback", c.submitFeedback);

module.exports = r;
