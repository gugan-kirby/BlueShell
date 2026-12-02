const config = require("../config/env");

const KEYS = ["PORT", "MONGO_URI", "JWT_SECRET"];
let saved;
beforeEach(() => { saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]])); });
afterEach(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
});

test("port defaults to 5000", () => {
  delete process.env.PORT;
  expect(config.port).toBe(5000);
});

test("a missing required variable throws a clear error", () => {
  delete process.env.MONGO_URI;
  expect(() => config.mongoUri).toThrow("Missing required environment variable: MONGO_URI");
});

test.each(["change-me", "short-secret"])("rejects weak JWT secret %p", (secret) => {
  process.env.JWT_SECRET = secret;
  expect(() => config.jwtSecret).toThrow(/at least 32 characters/);
});

test("accepts a long random JWT secret", () => {
  process.env.JWT_SECRET = "x".repeat(48);
  expect(config.jwtSecret).toHaveLength(48);
});

test("tests run against the in-memory database, never backend/.env", () => {
  expect(process.env.NODE_ENV).toBe("test");
  expect(process.env.MONGO_URI).toMatch(/^mongodb:\/\/127\.0\.0\.1:\d+\//);
  expect(process.env.MONGO_URI).not.toContain("127.0.0.1:1/");
});
