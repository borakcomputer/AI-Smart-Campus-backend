const mongoose = require("mongoose");
module.exports = mongoose.model("Course", new mongoose.Schema(
  {
    title: { type: String, required: true },
    code: { type: String, required: true, unique: true },
    credit: { type: Number, default: 3 },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    teacher: { type: mongoose.Schema.Types.ObjectId, ref: "Teacher" },
  },
  { timestamps: true }
));
