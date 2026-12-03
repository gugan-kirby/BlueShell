process.env.JWT_SECRET = "test-secret-0123456789-abcdefghijklmnop";
/* Belt and braces: even if .env were loaded, tests point at a dead port until the memory server is up */
process.env.MONGO_URI  = "mongodb://127.0.0.1:1/never-used";

const mongoose              = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");
const { resetRateLimits }   = require("../middleware/rateLimit");

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongod.getUri();
  await mongoose.connect(process.env.MONGO_URI);
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
  await resetRateLimits();
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
