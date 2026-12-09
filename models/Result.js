const mongoose = require("mongoose");

function gradeFor(m) {
  if (m >= 80) return ["A+", 4.0];
  if (m >= 75) return ["A", 3.75];
  if (m >= 70) return ["A-", 3.5];
  if (m >= 65) return ["B+", 3.25];
  if (m >= 60) return ["B", 3.0];
  if (m >= 55) return ["B-", 2.75];
  if (m >= 50) return ["C+", 2.5];
  if (m >= 45) return ["C", 2.25];
  if (m >= 40) return ["D", 2.0];
  return ["F", 0];
}

const schema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
    exam: { type: String, default: "Final" },
    marks: { type: Number, required: true, min: 0, max: 100 },
    grade: String,
    gpa: Number,
  },
  { timestamps: true }
);
schema.index({ student: 1, course: 1, exam: 1 }, { unique: true });
schema.pre("save", function (next) {
  [this.grade, this.gpa] = gradeFor(this.marks);
  next();
});
schema.statics.gradeFor = gradeFor;
module.exports = mongoose.model("Result", schema);
