const r = require("express").Router();
const c = require("../controllers/routineController");
const { protect, allow } = require("../middleware/auth");
r.get("/me", protect, allow("student"), c.mine);
r.get("/", protect, c.list);
r.post("/", protect, allow("admin"), c.create);
r.put("/:id", protect, allow("admin"), c.update);
r.delete("/:id", protect, allow("admin"), c.remove);
module.exports = r;
