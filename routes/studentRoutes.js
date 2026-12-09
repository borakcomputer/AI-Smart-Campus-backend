const r = require("express").Router();
const c = require("../controllers/personController")(require("../models/Student"), "student");
const { protect, allow } = require("../middleware/auth");
r.get("/", protect, allow("admin", "teacher"), c.list);
r.post("/", protect, allow("admin"), c.create);
r.put("/:id", protect, allow("admin"), c.update);
r.delete("/:id", protect, allow("admin"), c.remove);
module.exports = r;
