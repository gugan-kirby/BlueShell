const request = require("supertest");
const jwt     = require("jsonwebtoken");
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
