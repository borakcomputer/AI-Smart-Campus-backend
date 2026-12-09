const r = require("express").Router();
const { stats } = require("../controllers/dashboardController");
const { protect } = require("../middleware/auth");
r.get("/stats", protect, stats);
module.exports = r;
