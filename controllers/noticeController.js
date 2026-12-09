const Notice = require("../models/Notice");
const asyncHandler = require("../utils/asyncHandler");

// Everyone sees notices meant for "all" or their own group
exports.list = asyncHandler(async (req, res) => {
  const role = req.user.role;
  const filter = role === "admin" ? {} : { audience: { $in: ["all", role === "student" ? "students" : "teachers"] } };
  res.json(await Notice.find(filter).populate("postedBy", "name role").sort({ createdAt: -1 }));
});

exports.create = asyncHandler(async (req, res) =>
  res.status(201).json(await Notice.create({ ...req.body, postedBy: req.user._id })));

exports.remove = asyncHandler(async (req, res) => {
  const notice = await Notice.findById(req.params.id);
  if (!notice) return res.status(404).json({ message: "Not found" });
  if (req.user.role !== "admin" && String(notice.postedBy) !== String(req.user._id))
    return res.status(403).json({ message: "You can delete only your notices" });
  await notice.deleteOne();
  res.json({ message: "Deleted" });
});
