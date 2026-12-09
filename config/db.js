const mongoose = require("mongoose");

let connectionPromise;

module.exports = function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose.connection);

  if (typeof process.env.MONGO_URI !== "string" || !process.env.MONGO_URI.trim()) {
    return Promise.reject(new Error("MONGO_URI environment variable is required"));
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(process.env.MONGO_URI)
      .then(() => {
        console.log("MongoDB connected");
        return mongoose.connection;
      })
      .catch((err) => {
        console.error("MongoDB connection failed:", err.message);
        connectionPromise = null;
        throw err;
      });
  }

  return connectionPromise;
};
