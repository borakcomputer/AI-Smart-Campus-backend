const Result = require("../models/Result");
const Student = require("../models/Student");
const asyncHandler = require("../utils/asyncHandler");

// POST /api/results  { student, course, exam, marks }  (creates or updates)
exports.save = asyncHandler(async (req, res) => {
  const { student, course, exam = "Final", marks } = req.body;
  let doc = await Result.findOne({ student, course, exam });
  if (!doc) doc = new Result({ student, course, exam });
  doc.marks = marks;
  await doc.save();
  res.json(doc);
});

exports.list = asyncHandler(async (req, res) => {
  const filter = req.query.course ? { course: req.query.course } : {};
  res.json(await Result.find(filter)
    .populate({ path: "student", populate: { path: "user", select: "name" } })
    .populate("course", "title code credit").sort({ createdAt: -1 }));
});

exports.remove = asyncHandler(async (req, res) => {
  await Result.findByIdAndDelete(req.params.id);
  res.json({ message: "Deleted" });
});

// GET /api/results/me  (student) -> results + CGPA
exports.mine = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) return res.json({ results: [], cgpa: 0 });
  const results = await Result.find({ student: student._id }).populate("course", "title code credit");
  let points = 0, credits = 0;
  results.filter((r) => r.exam === "Final").forEach((r) => { const c = r.course?.credit || 0; points += r.gpa * c; credits += c; });
  res.json({ results, cgpa: credits ? +(points / credits).toFixed(2) : 0 });
});
