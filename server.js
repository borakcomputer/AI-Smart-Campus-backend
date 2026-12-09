require("dotenv").config();
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const cookieParser = require("cookie-parser");
const connectDB = require("./config/db");
const { apiLimiter } = require("./middleware/rateLimit");

const app = express();

const allowedOrigins = (process.env.CLIENT_URL || "")
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
  cors({
    origin: (origin, cb) => {
      if (!origin || !allowedOrigins.length) return cb(null, true);
      if (origin === "null" && process.env.NODE_ENV !== "production") return cb(null, true);
      if (allowedOrigins.includes(origin) || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
        return cb(null, true);
      }
      return cb(new Error("CORS origin not allowed"));
    },
    credentials: true,
  })
);
app.use(express.json({ limit: "1mb" }));
app.use(cookieParser());
app.use(require("./middleware/sanitize"));
app.use("/api", apiLimiter);

if (process.env.VERCEL) {
  app.use((req, res, next) => {
    connectDB().then(() => next()).catch(next);
  });
}

app.get("/", (req, res) => res.json({ ok: true, message: "API is running" }));
app.get("/api/health", (req, res) => res.json({ status: "ok" }));

app.use("/api/auth", require("./routes/authRoutes"));
app.use("/api/departments", require("./routes/departmentRoutes"));
app.use("/api/courses", require("./routes/courseRoutes"));
app.use("/api/students", require("./routes/studentRoutes"));
app.use("/api/teachers", require("./routes/teacherRoutes"));
app.use("/api/attendance", require("./routes/attendanceRoutes"));
app.use("/api/results", require("./routes/resultRoutes"));
app.use("/api/notices", require("./routes/noticeRoutes"));
app.use("/api/routines", require("./routes/routineRoutes"));
app.use("/api/dashboard", require("./routes/dashboardRoutes"));

// New AI & Complaint modules
app.use("/api/assistant", require("./routes/assistantRoutes"));
app.use("/api/admin/knowledge", require("./routes/knowledgeRoutes"));
app.use("/api/admin/assistant/knowledge", require("./routes/knowledgeRoutes"));
app.use("/api/complaints", require("./routes/complaintRoutes"));
app.use("/api/admin/complaints", require("./routes/adminComplaintRoutes"));
app.use("/api/admin", require("./routes/adminUserRoutes"));

app.use((req, res) => res.status(404).json({ message: "Route not found" }));
app.use((err, req, res, next) => {
  if (process.env.NODE_ENV !== "test") console.error(err);
  if (err.code === "LIMIT_FILE_SIZE") {
    return res.status(400).json({ message: "Attachment too large (max 5MB per file)" });
  }
  if (err.code === 11000) {
    return res.status(400).json({ message: "Duplicate record already exists" });
  }
  res.status(err.status || 500).json({ message: err.message || "Server error" });
});

const PORT = process.env.PORT || 7630;
if (require.main === module) {
  connectDB()
    .then(() => app.listen(PORT, () => console.log(`Server running on http://localhost:${PORT}`)))
    .catch((err) => {
      console.error("Server failed to start:", err.message);
      process.exitCode = 1;
    });
}

module.exports = app;
