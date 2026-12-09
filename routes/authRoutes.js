const r = require("express").Router();
const c = require("../controllers/authController");
const { protect } = require("../middleware/auth");
const { authLimiter } = require("../middleware/rateLimit");

r.post("/register", authLimiter, c.register);
r.post("/login", authLimiter, c.login);
r.post("/logout", c.logout);
r.get("/me", protect, c.me);
r.put("/me", protect, c.updateMe);
r.put("/change-password", protect, c.changePassword);

module.exports = r;
