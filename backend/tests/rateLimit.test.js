const request                             = require("supertest");
const app                                 = require("../app");
const { createUser, auth, TEST_PASSWORD } = require("./helpers");
const User                                = require("../models/User");
const config                              = require("../config/env");

/* app.js reads config.trustProxy once, at require time, so compare against the same expression
   (a developer's exported TRUST_PROXY must not fail this test) */
test("trust proxy follows config.trustProxy, which is off unless TRUST_PROXY is set (keeps the library's unconfigured-proxy warning)", () => {
  expect(app.get("trust proxy")).toBe(config.trustProxy || false);

  const saved = process.env.TRUST_PROXY; /* independent of the developer's shell */
  delete process.env.TRUST_PROXY;
  try {
    expect(config.trustProxy).toBe(0);
  } finally {
    if (saved !== undefined) process.env.TRUST_PROXY = saved;
  }
});

describe("login limiter", () => {
  test("blocks after 10 failed attempts per window", async () => {
    const body = { email: "nobody@test.com", password: "wrong-pass" };
    for (let i = 0; i < 10; i += 1) {
      expect((await request(app).post("/api/auth/login").send(body)).status).toBe(401);
    }
    const blocked = await request(app).post("/api/auth/login").send(body);
    expect(blocked.status).toBe(429);
    expect(blocked.body).toEqual({ success: false, message: expect.stringMatching(/too many/i) });
    const retryAfter = Number(blocked.headers["retry-after"]);
    expect(Number.isInteger(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(900);
  });

  test("responses carry draft-7 headers, not the legacy X-RateLimit-* ones", async () => {
    const res = await request(app).post("/api/auth/login").send({ email: "nobody@test.com", password: "x" });
    expect(res.status).toBe(401);
    expect(res.headers["ratelimit"]).toBeDefined();
    expect(res.headers["ratelimit-policy"]).toBeDefined();
    expect(res.headers["x-ratelimit-limit"]).toBeUndefined();
  });

  test("server errors (500) do not count toward the limit", async () => {
    const spy = jest.spyOn(User, "findOne").mockRejectedValue(new Error("db down"));
    try {
      for (let i = 0; i < 11; i += 1) {
        const res = await request(app).post("/api/auth/login").send({ email: "a@test.com", password: "x" });
        expect(res.status).toBe(500);
      }
    } finally {
      spy.mockRestore();
    }
    const { user } = await createUser();
    const ok = await request(app).post("/api/auth/login").send({ email: user.email, password: TEST_PASSWORD });
    expect(ok.status).toBe(200);
  });

  test("successful logins do not count toward the limit", async () => {
    const { user } = await createUser();
    for (let i = 0; i < 15; i += 1) {
      const res = await request(app).post("/api/auth/login").send({ email: user.email, password: TEST_PASSWORD });
      expect(res.status).toBe(200);
    }
  });
});

describe("register limiter", () => {
  test("blocks after 10 registrations per hour", async () => {
    for (let i = 0; i < 10; i += 1) {
      const res = await request(app).post("/api/auth/register")
        .send({ name: "U", email: `u${i}@test.com`, password: "secret123" });
      expect(res.status).toBe(201);
    }
    const blocked = await request(app).post("/api/auth/register")
      .send({ name: "U", email: "u99@test.com", password: "secret123" });
    expect(blocked.status).toBe(429);
  });
});

describe("contact limiter", () => {
  test("blocks after 5 messages per hour", async () => {
    const msg = { name: "A", email: "a@test.com", subject: "S", message: "M" };
    for (let i = 0; i < 5; i += 1) {
      expect((await request(app).post("/api/contact").send(msg)).status).toBe(201);
    }
    expect((await request(app).post("/api/contact").send(msg)).status).toBe(429);
  });
});

describe("profile password limiter", () => {
  const put = (token, body) => request(app).put("/api/auth/profile").set(auth(token)).send(body);
  const wrongCurrent = { password: "newpass123", currentPassword: "wrong-guess" };

  test("blocks after 10 wrong current passwords", async () => {
    const { token } = await createUser();
    for (let i = 0; i < 10; i += 1) {
      expect((await put(token, wrongCurrent)).status).toBe(400);
    }
    expect((await put(token, wrongCurrent)).status).toBe(429);
  });

  test("invalid non-password edits never count", async () => {
    const { token } = await createUser();
    for (let i = 0; i < 12; i += 1) {
      expect((await put(token, { name: "" })).status).toBe(400);
    }
  });

  test("valid non-password edits never count", async () => {
    const { token } = await createUser();
    for (let i = 0; i < 12; i += 1) {
      expect((await put(token, { name: `Name ${i}` })).status).toBe(200);
    }
  });

  test("password requests rejected for validation (not a wrong guess) do not count", async () => {
    const { token } = await createUser();
    for (let i = 0; i < 10; i += 1) {
      expect((await put(token, { password: "123", currentPassword: "wrong-guess" })).status).toBe(400);
    }
    expect((await put(token, wrongCurrent)).status).toBe(400);
  });

  test("the key is the client IP, so a stolen token cannot lock the owner out from elsewhere", async () => {
    app.set("trust proxy", 1);
    try {
      const { token } = await createUser();
      const from = (ip, body) => put(token, body).set("X-Forwarded-For", ip);
      for (let i = 0; i < 10; i += 1) expect((await from("203.0.113.1", wrongCurrent)).status).toBe(400);
      expect((await from("203.0.113.1", wrongCurrent)).status).toBe(429);
      expect((await from("203.0.113.2", wrongCurrent)).status).toBe(400);
    } finally {
      app.set("trust proxy", config.trustProxy || false);
    }
  });
});

describe("login limiter keys", () => {
  const login = (ip, email = "nobody@test.com") =>
    request(app).post("/api/auth/login").set("X-Forwarded-For", ip).send({ email, password: "wrong-pass" });

  beforeEach(() => app.set("trust proxy", 1));
  afterEach(() => app.set("trust proxy", config.trustProxy || false));

  test("IPv6 addresses in the same /56 (12::1 and ff::2 differ only below the 56th bit) share a bucket; IPv4 is unaffected", async () => {
    for (let i = 0; i < 10; i += 1) {
      expect((await login("2001:db8:abcd:12::1", `a${i}@test.com`)).status).toBe(401);
    }
    expect((await login("2001:db8:abcd:ff::2", "b@test.com")).status).toBe(429);
    expect((await login("203.0.113.9", "c@test.com")).status).toBe(401);
  });

  test("contact limits are per client: exhausting one IP leaves another untouched", async () => {
    const msg = { name: "A", email: "a@test.com", subject: "S", message: "M" };
    const send = (ip) => request(app).post("/api/contact").set("X-Forwarded-For", ip).send(msg);
    for (let i = 0; i < 5; i += 1) expect((await send("203.0.113.1")).status).toBe(201);
    expect((await send("203.0.113.1")).status).toBe(429);
    expect((await send("203.0.113.2")).status).toBe(201);
  });

  test("failures against one account from different networks are not account-locked (deliberate: avoids lockout DoS)", async () => {
    for (let i = 0; i < 15; i += 1) {
      expect((await login(`2001:db8:${i + 1}::1`, "victim@test.com")).status).toBe(401);
    }
  });
});

test("limits are reset between tests", async () => {
  /* the previous tests exhausted the limits; setup.js must have reset them */
  const res = await request(app).post("/api/auth/login").send({ email: "nobody@test.com", password: "x" });
  expect(res.status).toBe(401);
});
