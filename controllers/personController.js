const User = require("../models/User");
const asyncHandler = require("../utils/asyncHandler");

// Student and Teacher both have a login account (User) + a profile document
module.exports = (Model, role) => ({
  list: asyncHandler(async (req, res) =>
    res.json(await Model.find().populate("user", "name email").populate("department").sort({ createdAt: -1 }))),

  create: asyncHandler(async (req, res) => {
    const { name, email, password, ...profile } = req.body;
    if (!name || !email || !password) return res.status(400).json({ message: "Name, email, password required" });
    if (role === "student" && profile.semester !== undefined) {
      const semester = Number(profile.semester);
      if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
        return res.status(400).json({ message: "Semester must be between 1 and 8" });
      }
      profile.semester = semester;
    }
    if (await User.findOne({ email: email.toLowerCase() })) return res.status(400).json({ message: "Email already used" });
    const user = await User.create({ name, email, password, role });
    try {
      const doc = await Model.create({ ...profile, user: user._id });
      res.status(201).json(doc);
    } catch (e) {
      await User.findByIdAndDelete(user._id);
      throw e;
    }
  }),

  update: asyncHandler(async (req, res) => {
    const { name, email, password, ...profile } = req.body;
    if (role === "student" && profile.semester !== undefined) {
      const semester = Number(profile.semester);
      if (!Number.isInteger(semester) || semester < 1 || semester > 8) {
        return res.status(400).json({ message: "Semester must be between 1 and 8" });
      }
      profile.semester = semester;
    }
    const doc = await Model.findByIdAndUpdate(req.params.id, profile, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ message: "Not found" });
    const user = await User.findById(doc.user);
    if (name) user.name = name;
    if (email) user.email = email;
    if (password) user.password = password;
    await user.save();
    res.json(doc);
  }),

  remove: asyncHandler(async (req, res) => {
    const doc = await Model.findByIdAndDelete(req.params.id);
    if (doc) await User.findByIdAndDelete(doc.user);
    res.json({ message: "Deleted" });
  }),
});
