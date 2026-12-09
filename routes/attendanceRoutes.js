const r = require("express").Router();
const c = require("../controllers/attendanceController");
const { protect, allow } = require("../middleware/auth");
r.get("/me", protect, allow("student"), c.mine);
r.get("/", protect, allow("admin", "teacher"), c.list);
r.post("/", protect, allow("admin", "teacher"), c.mark);
module.exports = r;
