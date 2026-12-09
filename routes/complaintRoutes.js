const r = require("express").Router();
const c = require("../controllers/complaintController");
const { protect, allow } = require("../middleware/auth");
const { uploadComplaintAttachments } = require("../middleware/upload");
const { classifyLimiter } = require("../middleware/rateLimit");

r.use(protect);

r.post("/", uploadComplaintAttachments.array("attachments", 3), c.submit);
r.get("/my", c.myList);
r.get("/assigned", allow("admin", "teacher"), c.assignedList);
r.get("/staff-list", allow("admin"), c.staffList);
r.get("/:ticketNumber", c.detail);
r.post("/:id/comments", c.addComment);
r.patch("/:id/status", c.updateStatus);
r.post("/:id/classify", classifyLimiter, c.classify);
r.get("/:id/attachments/:filename", c.downloadAttachment);

module.exports = r;
