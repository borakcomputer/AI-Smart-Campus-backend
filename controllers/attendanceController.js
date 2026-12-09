const Attendance = require("../models/Attendance");
const Student = require("../models/Student");
const asyncHandler = require("../utils/asyncHandler");

// POST /api/attendance  { course, date, records: [{ student, status }] }
exports.mark = asyncHandler(async (req, res) => {
  const { course, date, records = [] } = req.body;
  if (!course || !date) return res.status(400).json({ message: "Course and date required" });
  await Promise.all(records.map((r) =>
    Attendance.findOneAndUpdate(
      { student: r.student, course, date },
      { status: r.status, markedBy: req.user._id },
      { upsert: true, new: true, runValidators: true }
    )));
  res.json({ message: `Attendance saved for ${records.length} students` });
});

// GET /api/attendance?course=&date=
exports.list = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.course) filter.course = req.query.course;
  if (req.query.date) filter.date = req.query.date;
  res.json(await Attendance.find(filter)
    .populate({ path: "student", populate: { path: "user", select: "name" } })
    .populate("course", "title code").sort({ date: -1 }));
});

// GET /api/attendance/me  (student)
exports.mine = asyncHandler(async (req, res) => {
  const student = await Student.findOne({ user: req.user._id });
  if (!student) return res.json({ records: [], percentage: 0 });
  const records = await Attendance.find({ student: student._id }).populate("course", "title code").sort({ date: -1 });
  const present = records.filter((r) => r.status !== "absent").length;
  res.json({ records, percentage: records.length ? Math.round((present / records.length) * 100) : 0 });
});
