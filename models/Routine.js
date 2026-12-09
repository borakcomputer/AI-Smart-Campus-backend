const mongoose = require("mongoose");
module.exports = mongoose.model("Routine", new mongoose.Schema(
  {
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department", required: true },
    semester: { type: Number, required: true, min: 1, max: 8 },
    day: { type: String, enum: ["Saturday", "Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday"], required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    course: { type: mongoose.Schema.Types.ObjectId, ref: "Course", required: true },
    room: String,
  },
  { timestamps: true }
));
