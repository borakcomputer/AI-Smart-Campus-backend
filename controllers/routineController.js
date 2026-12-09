const Routine = require("../models/Routine");
const Student = require("../models/Student");
const crud = require("../utils/crudController");
const asyncHandler = require("../utils/asyncHandler");

const base = crud(Routine, [{ path: "department" }, { path: "course", populate: { path: "teacher", populate: { path: "user", select: "name" } } }]);
module.exports = { ...base };

// GET /api/routines/me  (student: own department + semester)
module.exports.mine = asyncHandler(async (req, res) => {
  const s = await Student.findOne({ user: req.user._id });
  if (!s) return res.json([]);
  res.json(await Routine.find({ department: s.department, semester: s.semester }).populate("course", "title code").sort({ startTime: 1 }));
});
