const rateLimit = require("express-rate-limit");

const isTest = process.env.NODE_ENV === "test";

function makeLimiter(windowMs, max, message) {
  return rateLimit({
    windowMs,
    max: isTest ? 1000 : max,
    standardHeaders: true,
    legacyHeaders: false,
    message: { message },
  });
}

exports.authLimiter = makeLimiter(15 * 60 * 1000, 30, "Too many login attempts. Please try again later.");
exports.assistantLimiter = makeLimiter(60 * 1000, 20, "Too many AI assistant requests. Please wait a minute.");
exports.classifyLimiter = makeLimiter(60 * 1000, 20, "Too many classification requests. Please slow down.");
exports.apiLimiter = makeLimiter(15 * 60 * 1000, 500, "Too many requests from this IP.");
