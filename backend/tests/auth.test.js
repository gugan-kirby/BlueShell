const request = require("supertest");
const jwt     = require("jsonwebtoken");
const bcrypt  = require("bcryptjs");
const app     = require("../app");
const { signToken, verifyToken } = require("../utils/token");

const creds = { name: "Asha", email: "asha@test.com", password: "secret123" };

describe("POST /api/auth/register", () => {
  test("returns a token and a user without the password hash", async () => {
    const res = await request(app).post("/api/auth/register").send(creds);
    expect(res.status).toBe(201);
    expect(typeof res.body.token).toBe("string");
    expect(res.body.user.email).toBe("asha@test.com");
    expect(res.body.user.password).toBeUndefined();
    expect(verifyToken(res.body.token).sub).toBe(String(res.body.user._id));
  });

  test.each([
    ["numeric password", { ...creds, password: 1234567 }],
    ["object email",     { ...creds, email: { $ne: "" } }],
    ["numeric name",     { ...creds, name: 42 }],
  ])("rejects a %s with 400", async (_label, body) => {
    const res = await request(app).post("/api/auth/register").send(body);
    expect(res.status).toBe(400);
  });

  test("rejects a malformed email with 400", async () => {
    const res = await request(app).post("/api/auth/register").send({ ...creds, email: "not-an-email" });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Please enter a valid email address");
  });

  test("stores the email trimmed and lowercased", async () => {
    const res = await request(app).post("/api/auth/register").send({ ...creds, email: "  A@B.CO " });
    expect(res.status).toBe(201);
    expect(res.body.user.email).toBe("a@b.co");
  });

  test.each([
    ["array phone",          ["1", "2"]],
    ["21-character phone",   "1".repeat(21)],
  ])("rejects an %s with 400", async (_label, phone) => {
    const res = await request(app).post("/api/auth/register").send({ ...creds, phone });
    expect(res.status).toBe(400);
  });

  test("accepts a 20-character phone", async () => {
    const res = await request(app).post("/api/auth/register").send({ ...creds, phone: "1".repeat(20) });
    expect(res.status).toBe(201);
  });

  test("a duplicate-key race (findOne misses, unique index hits) returns 400 Email already registered", async () => {
    expect((await request(app).post("/api/auth/register").send(creds)).status).toBe(201);
    const User = require("../models/User");
    const spy  = jest.spyOn(User, "findOne").mockResolvedValue(null);
    try {
      const res = await request(app).post("/api/auth/register").send(creds);
      expect(res.status).toBe(400);
      expect(res.body.message).toBe("Email already registered");
    } finally {
      spy.mockRestore();
    }
  });

  test("hides internal error details", async () => {
    const User = require("../models/User");
    const spy  = jest.spyOn(User, "findOne").mockRejectedValue(new Error("secret db detail"));
    const log  = jest.spyOn(console, "error").mockImplementation(() => {});
    try {
      const res = await request(app).post("/api/auth/register").send(creds);
      expect(res.status).toBe(500);
      expect(res.body.message).toBe("Internal server error");
      expect(JSON.stringify(res.body)).not.toMatch(/secret db detail/);
    } finally {
      spy.mockRestore();
      log.mockRestore();
    }
  });
});

describe("POST /api/auth/login", () => {
  beforeEach(async () => {
    expect((await request(app).post("/api/auth/register").send(creds)).status).toBe(201);
  });

  test("returns a token for valid credentials", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: creds.email, password: creds.password });
    expect(res.status).toBe(200);
    expect(verifyToken(res.body.token).sub).toBe(String(res.body.user._id));
  });

  test("rejects a wrong password with 401 and no token", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: creds.email, password: "wrong-pass" });
    expect(res.status).toBe(401);
    expect(res.body.token).toBeUndefined();
  });

  test.each([
    ["numeric password, existing email", () => ({ email: creds.email, password: 123456 })],
    ["numeric password, unknown email",  () => ({ email: "nobody@test.com", password: 123456 })],
    ["object email",                     () => ({ email: { $gt: "" }, password: creds.password })],
    ["blank email",                      () => ({ email: "  ", password: creds.password })],
  ])("rejects %s with 400, so existing and unknown accounts look the same", async (_label, make) => {
    const res = await request(app).post("/api/auth/login").send(make());
    expect(res.status).toBe(400);
  });

  test("an unknown email still costs one bcrypt compare (no timing oracle)", async () => {
    const spy = jest.spyOn(bcrypt, "compare");
    try {
      const res = await request(app).post("/api/auth/login").send({ email: "nobody@test.com", password: "wrong-pass" });
      expect(res.status).toBe(401);
      expect(spy).toHaveBeenCalledTimes(1);
    } finally {
      spy.mockRestore();
    }
  });
});

describe("verifyToken", () => {
  const SECRET = process.env.JWT_SECRET;

  test("rejects a token signed with another secret", () => {
    expect(() => verifyToken(jwt.sign({ sub: "x" }, "y".repeat(40)))).toThrow(/invalid signature/);
  });

  test("rejects an expired token", () => {
    const token = jwt.sign({ sub: "x", exp: Math.floor(Date.now() / 1000) - 10 }, SECRET);
    expect(() => verifyToken(token)).toThrow(/expired/);
  });

  test("rejects a token using a different algorithm", () => {
    expect(() => verifyToken(jwt.sign({ sub: "x" }, SECRET, { algorithm: "HS512" }))).toThrow(/invalid algorithm/);
  });

  test("payload carries only sub, ver, iat and exp (no role)", () => {
    expect(Object.keys(verifyToken(signToken({ _id: "abc", tokenVersion: 3 }))).sort()).toEqual(["exp", "iat", "sub", "ver"]);
  });
});
