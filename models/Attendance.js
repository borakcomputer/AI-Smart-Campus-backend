const mongoose = require("mongoose");
const schema = new mongoose.Schema(
  {
    student: { type: mongoose.Schema.Types.ObjectId, ref: "Student", required: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
    date: { type: String, required: true }, // YYYY-MM-DD
    status: { type: String, enum: ["present", "absent", "late"], required: true },
    markedBy: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true }
);
schema.index({ student: 1, course: 1, date: 1 }, { unique: true });
module.exports = mongoose.model("Attendance", schema);
