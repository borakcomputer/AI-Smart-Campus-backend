const r = require("express").Router();
const Department = require("../models/Department");
const c = require("../utils/crudController")(Department, "");
const { protect, allow } = require("../middleware/auth");
const asyncHandler = require("../utils/asyncHandler");

r.get("/public", asyncHandler(async (req, res) => {
  res.json(await Department.find().select("name code").sort({ name: 1 }).lean());
}));
r.get("/", protect, c.list);
r.get("/:id", protect, c.get);
r.post("/", protect, allow("admin"), asyncHandler(async (req, res) => {
  const count = typeof Department.countDocuments === "function"
    ? await Department.countDocuments()
    : 0;
  if (count >= 4) {
    return res.status(400).json({ message: "Only 4 departments are allowed" });
  }
  await c.create(req, res);
}));
r.put("/:id", protect, allow("admin"), c.update);
r.delete("/:id", protect, allow("admin"), c.remove);

module.exports = r;
