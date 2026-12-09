const r = require("express").Router();
const c = require("../controllers/noticeController");
const { protect, allow } = require("../middleware/auth");
r.get("/", protect, c.list);
r.post("/", protect, allow("admin", "teacher"), c.create);
r.delete("/:id", protect, allow("admin", "teacher"), c.remove);
module.exports = r;
