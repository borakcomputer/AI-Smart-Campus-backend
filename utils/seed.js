// One-time admin seed: set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD in .env, then run `npm run seed`
require("dotenv").config();
const mongoose = require("mongoose");
const User = require("../models/User");

(async () => {
  const email = (process.env.SEED_ADMIN_EMAIL || "").trim().toLowerCase();
  const password = process.env.SEED_ADMIN_PASSWORD || "";
  const name = (process.env.SEED_ADMIN_NAME || "Super Admin").trim();

  if (!email || !password || password.length < 6) {
    console.error("Please set SEED_ADMIN_EMAIL and SEED_ADMIN_PASSWORD (min 6 chars) in environment variables.");
    process.exit(1);
  }

  await mongoose.connect(process.env.MONGO_URI);
  if (await User.findOne({ email })) {
    console.log("Admin already exists ->", email);
  } else {
    await User.create({ name, email, password, role: "admin" });
    console.log("Admin created ->", email);
  }
  await mongoose.disconnect();
})();
