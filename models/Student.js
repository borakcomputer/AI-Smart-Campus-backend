const mongoose = require("mongoose");
module.exports = mongoose.model("Student", new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    roll: { type: String, required: true, unique: true },
    department: { type: mongoose.Schema.Types.ObjectId, ref: "Department" },
    semester: { type: Number, default: 1, min: 1, max: 8 },
    phone: String,
    address: String,
  },
  { timestamps: true }
));
