jest.mock("mongoose", () => ({
  connection: { readyState: 0 },
  connect: jest.fn(),
}));

const mongoose = require("mongoose");
const connectDB = require("../config/db");

describe("MongoDB connection configuration", () => {
  const originalMongoUri = process.env.MONGO_URI;

  afterEach(() => {
    if (originalMongoUri === undefined) {
      delete process.env.MONGO_URI;
    } else {
      process.env.MONGO_URI = originalMongoUri;
    }
    jest.clearAllMocks();
  });

  test("reports a missing MONGO_URI without calling mongoose.connect", async () => {
    delete process.env.MONGO_URI;

    await expect(connectDB()).rejects.toThrow("MONGO_URI environment variable is required");
    expect(mongoose.connect).not.toHaveBeenCalled();
  });
});
