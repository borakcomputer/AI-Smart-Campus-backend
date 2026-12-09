const r = require("express").Router();
const c = require("../controllers/complaintController");
const { protect, allow } = require("../middleware/auth");

r.use(protect, allow("admin"));

r.get("/", c.adminList);
r.get("/reports", c.reports);
r.patch("/:id/assign", c.assign);
r.patch("/:id/status", c.updateStatus);
r.get("/:id/ai-suggestion", c.getAiSuggestion);
r.patch("/:id/ai-suggestion", c.reviewAiSuggestion);

module.exports = r;
