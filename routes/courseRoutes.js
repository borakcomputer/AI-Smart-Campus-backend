const r = require("express").Router();
const c = require("../utils/crudController")(require("../models/Course"), [{ path: "department" }, { path: "teacher", populate: { path: "user", select: "name" } }]);
const { protect, allow } = require("../middleware/auth");
r.get("/", protect, c.list);
r.get("/:id", protect, c.get);
r.post("/", protect, allow("admin"), c.create);
r.put("/:id", protect, allow("admin"), c.update);
r.delete("/:id", protect, allow("admin"), c.remove);
module.exports = r;
