jest.mock("mongoose", () => ({
  connection: { readyState: 0 },
  connect: jest.fn(),
}));

const mongoose = require("mongoose");
const connectDB = require("../config/db");

describe("MongoDB connection configuration", () => {
  const originalMongoUri = process.env.MONGO_URI;
  const originalMongoDbUri = process.env.MONGODB_URI;

  afterEach(() => {
    if (originalMongoUri === undefined) {
      delete process.env.MONGO_URI;
    } else {
      process.env.MONGO_URI = originalMongoUri;
    }
    if (originalMongoDbUri === undefined) {
      delete process.env.MONGODB_URI;
    } else {
      process.env.MONGODB_URI = originalMongoDbUri;
    }
    jest.clearAllMocks();
  });

  test("reports a missing MongoDB URI without calling mongoose.connect", async () => {
    delete process.env.MONGO_URI;
    delete process.env.MONGODB_URI;

    await expect(connectDB()).rejects.toThrow("MONGO_URI or MONGODB_URI environment variable is required");
    expect(mongoose.connect).not.toHaveBeenCalled();
  });

  test("accepts MONGODB_URI as an alternative environment variable", async () => {
    const uri = "mongodb://example.test/smart-campus";
    process.env.MONGODB_URI = uri;
    delete process.env.MONGO_URI;

    jest.resetModules();
    const freshMongoose = require("mongoose");
    freshMongoose.connect.mockResolvedValue(freshMongoose.connection);
    const freshConnectDB = require("../config/db");

    await freshConnectDB();
    expect(freshMongoose.connect).toHaveBeenCalledWith(uri);
  });
});
