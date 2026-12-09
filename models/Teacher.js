const mongoose = require("mongoose");
module.exports = mongoose.model("Teacher", new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    employeeId: { type: String, required: true, unique: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
    designation: { type: String, default: "Lecturer" },
    phone: String,
  },
  { timestamps: true }
));
