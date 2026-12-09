const jwt = require("jsonwebtoken");
const User = require("../models/User");

// Checks the JWT token sent as "Authorization: Bearer <token>" or httpOnly cookie
exports.protect = async (req, res, next) => {
  const header = req.headers.authorization || "";
  const bearerToken = header.startsWith("Bearer ") ? header.slice(7) : null;
  const cookieToken = req.cookies && req.cookies.token ? req.cookies.token : null;
  const token = bearerToken || cookieToken;
  if (!token) return res.status(401).json({ message: "Not logged in" });
  try {
    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    req.user = await User.findById(decoded.id).select("-password");
    if (!req.user) return res.status(401).json({ message: "User not found" });
    if (req.user.isActive === false) return res.status(401).json({ message: "Account is deactivated" });
    next();
  } catch {
    res.status(401).json({ message: "Invalid or expired token" });
  }
};

// Allows only the given roles, e.g. allow("admin", "teacher")
exports.allow = (...roles) => (req, res, next) =>
  roles.includes(req.user.role) ? next() : res.status(403).json({ message: "Access denied" });
