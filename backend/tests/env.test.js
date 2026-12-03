const config = require("../config/env");

const KEYS = ["PORT", "MONGO_URI", "JWT_SECRET", "JWT_EXPIRES_IN", "TRUST_PROXY"];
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

test("JWT_EXPIRES_IN digits are treated as seconds", () => {
  process.env.JWT_EXPIRES_IN = "3600";
  expect(config.jwtExpiresIn).toBe(3600);
});

test("JWT_EXPIRES_IN defaults to 7d and rejects garbage", () => {
  delete process.env.JWT_EXPIRES_IN;
  expect(config.jwtExpiresIn).toBe("7d");
  process.env.JWT_EXPIRES_IN = "abc";
  expect(() => config.jwtExpiresIn).toThrow(/timespan/);
});

test.each(["0", "0d"])("JWT_EXPIRES_IN rejects non-positive %p", (value) => {
  process.env.JWT_EXPIRES_IN = value;
  expect(() => config.jwtExpiresIn).toThrow(/timespan/);
});

test("validate throws when configuration is invalid", () => {
  process.env.JWT_SECRET = "short";
  expect(() => config.validate()).toThrow(/at least 32 characters/);
});

test("validate passes with good configuration and checks expiry too", () => {
  process.env.JWT_SECRET = "x".repeat(48);
  process.env.MONGO_URI = "mongodb://127.0.0.1:27017/x";
  delete process.env.JWT_EXPIRES_IN;
  expect(() => config.validate()).not.toThrow();
  process.env.JWT_EXPIRES_IN = "0";
  expect(() => config.validate()).toThrow(/timespan/);
});

test("trustProxy defaults to 0", () => {
  delete process.env.TRUST_PROXY;
  expect(config.trustProxy).toBe(0);
});

test("trustProxy parses a hop count", () => {
  process.env.TRUST_PROXY = "1";
  expect(config.trustProxy).toBe(1);
});

test.each(["true", "-1", "1.5", ""])("trustProxy rejects %p", (value) => {
  process.env.TRUST_PROXY = value;
  expect(() => config.trustProxy).toThrow(/TRUST_PROXY/);
});
