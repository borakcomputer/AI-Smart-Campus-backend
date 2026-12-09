const fs = require("fs");
const os = require("os");
const path = require("path");
const crypto = require("crypto");
const multer = require("multer");

const UPLOAD_DIR = process.env.VERCEL
  ? path.join(os.tmpdir(), "smart-campus-complaints")
  : path.join(__dirname, "..", "uploads", "complaints");
fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp", "application/pdf", "text/plain"]);
const EXT_BY_MIME = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "application/pdf": ".pdf",
  "text/plain": ".txt",
};

const storage = multer.diskStorage({
  destination: (req, file, cb) => cb(null, UPLOAD_DIR),
  filename: (req, file, cb) => {
    const ext = EXT_BY_MIME[file.mimetype] || "";
    cb(null, `${Date.now()}-${crypto.randomBytes(8).toString("hex")}${ext}`);
  },
});

const uploadComplaintAttachments = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 3 },
  fileFilter: (req, file, cb) => {
    if (!ALLOWED_MIME.has(file.mimetype)) {
      const err = new Error("Unsupported file type. Only JPG, PNG, WEBP, PDF, or TXT allowed.");
      err.status = 400;
      return cb(err);
    }
    cb(null, true);
  },
});

module.exports = { uploadComplaintAttachments, UPLOAD_DIR };
