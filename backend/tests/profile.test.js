const request = require("supertest");
const app     = require("../app");
const User    = require("../models/User");
const { createUser, auth, TEST_PASSWORD } = require("./helpers");

describe("GET /api/auth/profile", () => {
  test("401 without a token", async () => {
    expect((await request(app).get("/api/auth/profile")).status).toBe(401);
  });

  test("returns the caller's profile and ignores ?userId", async () => {
    const me = await createUser();
    const victim = await createUser();
    const res = await request(app).get(`/api/auth/profile?userId=${victim.user._id}`).set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(me.user.email);
    expect(res.body.data.password).toBeUndefined();
  });
});

describe("PUT /api/auth/profile", () => {
  test("401 without a token", async () => {
    expect((await request(app).put("/api/auth/profile").send({ name: "X" })).status).toBe(401);
  });

  test("cannot modify another user via body.userId", async () => {
    const me = await createUser();
    const victim = await createUser({ name: "Victim" });
    const res = await request(app)
      .put("/api/auth/profile")
      .set(auth(me.token))
      .send({ userId: String(victim.user._id), name: "Hacked" });
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(me.user.email);
    expect(res.body.data.password).toBeUndefined();
    expect((await User.findById(victim.user._id)).name).toBe("Victim");
  });

  test("password change requires the current password", async () => {
    const me = await createUser();
    const res = await request(app).put("/api/auth/profile").set(auth(me.token)).send({ password: "newpass123" });
    expect(res.status).toBe(400);
  });

  test("non-string password is rejected with a clear message", async () => {
    const me = await createUser();
    const res = await request(app)
      .put("/api/auth/profile")
      .set(auth(me.token))
      .send({ password: 12345678, currentPassword: TEST_PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/string of at least 6/);
  });

  test("wrong current password changes nothing (no partial update, old token still valid)", async () => {
    const me = await createUser({ name: "Original" });
    const res = await request(app)
      .put("/api/auth/profile")
      .set(auth(me.token))
      .send({ name: "Changed", password: "newpass123", currentPassword: "wrong-one" });
    expect(res.status).toBe(400);
    const fresh = await User.findById(me.user._id);
    expect(fresh.name).toBe("Original");
    expect(fresh.tokenVersion).toBe(0);
    expect((await request(app).get("/api/auth/profile").set(auth(me.token))).status).toBe(200);
    const login = await request(app).post("/api/auth/login").send({ email: me.user.email, password: TEST_PASSWORD });
    expect(login.status).toBe(200);
  });

  test.each([
    ["object name", { name: { $gt: "" } }],
    ["blank name", { name: "   " }],
    ["object phone", { phone: {} }],
    ["non-string address field", { address: { city: {} } }],
    ["string address", { address: "Chennai" }],
    ["object currentPassword", { password: "newpass123", currentPassword: { $ne: null } }],
    ["numeric password", { password: 12345678, currentPassword: TEST_PASSWORD }],
  ])("400 (not 500) for %s", async (_label, body) => {
    const me = await createUser();
    const res = await request(app).put("/api/auth/profile").set(auth(me.token)).send(body);
    expect(res.status).toBe(400);
    expect(res.body.message).not.toMatch(/Cast|validation failed|Illegal arguments/i);
  });

  test("password change succeeds, returns a working token and revokes older tokens", async () => {
    const me = await createUser();
    const res = await request(app)
      .put("/api/auth/profile")
      .set(auth(me.token))
      .send({ password: "newpass123", currentPassword: TEST_PASSWORD });
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe("string");

    expect((await request(app).get("/api/auth/profile").set(auth(me.token))).status).toBe(401);
    expect((await request(app).get("/api/auth/profile").set(auth(res.body.token))).status).toBe(200);

    const login = await request(app).post("/api/auth/login").send({ email: me.user.email, password: "newpass123" });
    expect(login.status).toBe(200);
  });

  test("updating other fields keeps existing tokens valid", async () => {
    const me = await createUser();
    const res = await request(app).put("/api/auth/profile").set(auth(me.token)).send({ name: "New Name" });
    expect(res.status).toBe(200);
    expect(res.body.token).toBeUndefined();
    expect((await request(app).get("/api/auth/profile").set(auth(me.token))).status).toBe(200);
  });
});

describe("User.tokenVersion", () => {
  test("starts at 0 and only increments when the password changes", async () => {
    const { user } = await createUser();
    expect(user.tokenVersion).toBe(0);
    user.name = "Renamed";
    await user.save();
    expect(user.tokenVersion).toBe(0);
    user.password = "another-pass";
    await user.save();
    expect(user.tokenVersion).toBe(1);
  });
});
