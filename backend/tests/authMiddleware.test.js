const express                                   = require("express");
const jwt                                       = require("jsonwebtoken");
const request                                   = require("supertest");
const { authenticate, optionalAuth, adminOnly } = require("../middleware/auth");
const User                                      = require("../models/User");
const { signToken }                             = require("../utils/token");
const { createUser, createAdmin, auth }         = require("./helpers");

function appWith(...middleware) {
  const app = express();
  app.get("/t", ...middleware, (req, res) => res.json({ id: req.user ? String(req.user._id) : null }));
  return app;
}

describe("authenticate", () => {
  const app = appWith(authenticate);

  test("401 without a token", async () => {
    expect((await request(app).get("/t")).status).toBe(401);
  });

  test("401 with a malformed token", async () => {
    expect((await request(app).get("/t").set(auth("not-a-jwt"))).status).toBe(401);
  });

  test("401 when the token version no longer matches the user", async () => {
    const { user, token } = await createUser();
    await User.findByIdAndUpdate(user._id, { $inc: { tokenVersion: 1 } });
    expect((await request(app).get("/t").set(auth(token))).status).toBe(401);
  });

  test("401 for a token without a version claim", async () => {
    const { user } = await createUser();
    const token = jwt.sign({ sub: String(user._id) }, process.env.JWT_SECRET);
    expect((await request(app).get("/t").set(auth(token))).status).toBe(401);
  });

  test("401 for a token whose ver is a string", async () => {
    const { user } = await createUser();
    const token = jwt.sign({ sub: String(user._id), ver: "0" }, process.env.JWT_SECRET);
    expect((await request(app).get("/t").set(auth(token))).status).toBe(401);
  });

  test("legacy user without a stored tokenVersion can use a freshly signed token", async () => {
    const { user } = await createUser();
    await User.collection.updateOne({ _id: user._id }, { $unset: { tokenVersion: "" } });
    const token = signToken(await User.findById(user._id));
    expect((await request(app).get("/t").set(auth(token))).status).toBe(200);
  });

  test("401 when the user no longer exists", async () => {
    const { user, token } = await createUser();
    await User.findByIdAndDelete(user._id);
    expect((await request(app).get("/t").set(auth(token))).status).toBe(401);
  });

  test("attaches the user for a valid token", async () => {
    const { user, token } = await createUser();
    const res = await request(app).get("/t").set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(String(user._id));
  });

  test("401 for an expired token", async () => {
    const { user } = await createUser();
    const token = jwt.sign({ sub: String(user._id), exp: Math.floor(Date.now() / 1000) - 10 }, process.env.JWT_SECRET);
    expect((await request(app).get("/t").set(auth(token))).status).toBe(401);
  });

  test("401 for a token signed with another secret", async () => {
    const { user } = await createUser();
    const token = jwt.sign({ sub: String(user._id) }, "z".repeat(40));
    expect((await request(app).get("/t").set(auth(token))).status).toBe(401);
  });

  test("401 for an unsigned alg:none token", async () => {
    const { user } = await createUser();
    const token = jwt.sign({ sub: String(user._id) }, null, { algorithm: "none" });
    expect((await request(app).get("/t").set(auth(token))).status).toBe(401);
  });

  test.each([["non-ObjectId string", "nope"], ["query-operator object", { $ne: null }]])(
    "401 for a signed token whose sub is a %s",
    async (_label, sub) => {
      await createUser(); /* a user exists that a malicious query could match */
      const token = jwt.sign({ sub }, process.env.JWT_SECRET);
      expect((await request(app).get("/t").set(auth(token))).status).toBe(401);
    }
  );

  test("500 (not 401) when the database fails", async () => {
    const { token } = await createUser();
    jest.spyOn(User, "findById").mockRejectedValueOnce(new Error("db down"));
    expect((await request(app).get("/t").set(auth(token))).status).toBe(500);
  });

  test("500 (not 401) when the JWT secret is misconfigured", async () => {
    const { token } = await createUser();
    const saved = process.env.JWT_SECRET;
    process.env.JWT_SECRET = "short";
    try {
      expect((await request(app).get("/t").set(auth(token))).status).toBe(500);
    } finally {
      process.env.JWT_SECRET = saved;
    }
  });

  test.each([
    ["lowercase scheme", (t) => `bearer ${t}`, 200],
    ["extra spaces", (t) => `Bearer   ${t}`, 200],
    ["Basic scheme", (t) => `Basic ${t}`, 401],
    ["trailing junk", (t) => `Bearer ${t} junk`, 401],
  ])("Authorization header with %s", async (_label, build, expected) => {
    const { token } = await createUser();
    expect((await request(app).get("/t").set("Authorization", build(token))).status).toBe(expected);
  });
});

describe("adminOnly", () => {
  const app = appWith(...adminOnly);

  test("401 (not 403) without a token", async () => {
    expect((await request(app).get("/t")).status).toBe(401);
  });

  test("403 for a regular user", async () => {
    const { token } = await createUser();
    expect((await request(app).get("/t").set(auth(token))).status).toBe(403);
  });

  test("403 after an admin is demoted (role read from DB, not token)", async () => {
    const { user, token } = await createAdmin();
    await User.findByIdAndUpdate(user._id, { role: "user" });
    expect((await request(app).get("/t").set(auth(token))).status).toBe(403);
  });

  test("200 for an admin", async () => {
    const { token } = await createAdmin();
    expect((await request(app).get("/t").set(auth(token))).status).toBe(200);
  });
});

describe("optionalAuth", () => {
  const app = appWith(optionalAuth);

  test("a revoked token falls back to guest", async () => {
    const { user, token } = await createUser();
    await User.findByIdAndUpdate(user._id, { $inc: { tokenVersion: 1 } });
    const res = await request(app).get("/t").set(auth(token));
    expect(res.status).toBe(200);
    expect(res.body.id).toBeNull();
  });

  test("continues as anonymous without a token", async () => {
    const res = await request(app).get("/t");
    expect(res.status).toBe(200);
    expect(res.body.id).toBeNull();
  });

  test("continues as anonymous with an invalid token", async () => {
    const res = await request(app).get("/t").set(auth("garbage"));
    expect(res.status).toBe(200);
    expect(res.body.id).toBeNull();
  });

  test("attaches the user for a valid token", async () => {
    const { user, token } = await createUser();
    expect((await request(app).get("/t").set(auth(token))).body.id).toBe(String(user._id));
  });

  test("500 (not anonymous) when the database fails", async () => {
    const { token } = await createUser();
    jest.spyOn(User, "findById").mockRejectedValueOnce(new Error("db down"));
    expect((await request(app).get("/t").set(auth(token))).status).toBe(500);
  });
});
