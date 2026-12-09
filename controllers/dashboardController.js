const asyncHandler = require("../utils/asyncHandler");
const [Student, Teacher, Department, Course, Notice] =
  ["Student", "Teacher", "Department", "Course", "Notice"].map((m) => require(`../models/${m}`));

exports.stats = asyncHandler(async (req, res) => {
  const [students, teachers, departments, courses, notices] = await Promise.all(
    [Student, Teacher, Department, Course, Notice].map((M) => M.countDocuments()));
  res.json({ students, teachers, departments, courses, notices });
});
