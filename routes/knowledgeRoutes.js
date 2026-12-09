const r = require("express").Router();
const c = require("../controllers/knowledgeController");
const { protect, allow } = require("../middleware/auth");

r.use(protect, allow("admin"));

r.get("/", c.list);
r.get("/:id", c.get);
r.post("/", c.create);
r.put("/:id", c.update);
r.patch("/:id/status", c.updateStatus);
r.post("/:id/reindex", c.reindex);
r.delete("/:id", c.remove);

module.exports = r;
