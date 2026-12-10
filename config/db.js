const mongoose = require("mongoose");

let connectionPromise;

module.exports = function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose.connection);

  const mongoUri = process.env.MONGO_URI || process.env.MONGODB_URI;
  if (typeof mongoUri !== "string" || !mongoUri.trim()) {
    return Promise.reject(new Error("MONGO_URI or MONGODB_URI environment variable is required"));
  }

  if (!connectionPromise) {
    connectionPromise = mongoose
      .connect(mongoUri)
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
