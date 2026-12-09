const r = require("express").Router();
const c = require("../controllers/adminUserController");
const { protect, allow } = require("../middleware/auth");

r.use(protect, allow("admin"));

r.get("/users", c.listUsers);
r.patch("/users/:id/role", c.updateRole);
r.patch("/users/:id/active", c.setActive);
r.get("/audit-logs", c.listAuditLogs);

module.exports = r;
