const request                           = require("supertest");
const app                               = require("../app");
const { isSafeUrl }                     = require("../utils/url");
const { escapeRegex }                   = require("../utils/regex");
const { createAdmin, createUser, auth } = require("./helpers");

describe("isSafeUrl", () => {
  test.each([
    "https://images.unsplash.com/photo-1?w=600&q=85",
    "http://example.com/a.png",
    "watch1",
    "categories.html?cat=Home",
    "images/team/a.png",
    "",
    "HTTPS://OK.COM/A.PNG",
    "categories.html?cat=Home&sort=new",
  ])("accepts %p", (url) => expect(isSafeUrl(url)).toBe(true));

  test.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    " javascript:alert(1)",
    "java\tscript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "vbscript:msgbox(1)",
    "//evil.example.com/x.png",
    "\\\\evil.example.com/x.png",
    'x" onerror="alert(1)',
    "https://ok.com/a.png\" onerror=\"alert(1)",
    "https://ok.com/<script>",
    "javascript&#58alert&#40document.domain&#41",
    "javascript&#x3A;alert(1)",
    "java&#115cript&#58x",
    "javascript&colon;alert(1)",
    "https://ok.com/a&#34;onerror=x",
    "https://a.com/\u0001x",
    "x\ny",
  ])("rejects %p", (url) => expect(isSafeUrl(url)).toBe(false));

  test("rejects non-strings", () => {
    expect(isSafeUrl({ $ne: null })).toBe(false);
    expect(isSafeUrl(["https://ok.com"])).toBe(false);
  });
});

describe("escapeRegex", () => {
  test("escapes every metacharacter", () => {
    const s = ".*+?^${}()|[]\\/";
    expect(new RegExp(`^${escapeRegex(s)}$`).test(s)).toBe(true);
  });
});

describe("models reject unsafe URLs", () => {
  test("banner with javascript: buttonUrl is rejected with 400", async () => {
    const { token } = await createAdmin();
    const res = await request(app).post("/api/banners").set(auth(token))
      .send({ title: "T", image: "https://ok.com/a.png", buttonUrl: "javascript:alert(1)" });
    expect(res.status).toBe(400);
  });

  test("banner with entity-encoded javascript: URL is rejected with 400", async () => {
    const { token } = await createAdmin();
    const res = await request(app).post("/api/banners").set(auth(token))
      .send({ title: "T", image: "https://ok.com/a.png", buttonUrl: "javascript&#58alert&#40document.domain&#41" });
    expect(res.status).toBe(400);
  });

  test("banner without buttonUrl gets a default that validates", async () => {
    const { token } = await createAdmin();
    const res = await request(app).post("/api/banners").set(auth(token)).send({ title: "T", image: "https://ok.com/a.png" });
    expect(res.status).toBe(201);
    expect(res.body.data.buttonUrl).toBe("shop.html");
  });

  test.each(["patch", "put"])("product %s with attribute-breaking image is rejected with 400", async (method) => {
    const { token } = await createAdmin();
    const created = await request(app).post("/api/products").set(auth(token))
      .send({ name: "Lamp", category: "Home", price: 1, image: "lamp" });
    expect(created.status).toBe(201);
    const res = await request(app)[method](`/api/products/${created.body.data._id}`).set(auth(token))
      .send({ image: 'x" onerror="alert(1)' });
    expect(res.status).toBe(400);
  });

  test("category and banner updates also validate", async () => {
    const { token } = await createAdmin();
    const cat = await request(app).post("/api/categories").set(auth(token)).send({ name: "Home", image: "home" });
    expect(cat.status).toBe(201);
    expect((await request(app).patch(`/api/categories/${cat.body.data._id}`).set(auth(token))
      .send({ image: "javascript:alert(1)" })).status).toBe(400);
    const ban = await request(app).post("/api/banners").set(auth(token)).send({ title: "T", image: "https://ok.com/a.png" });
    expect(ban.status).toBe(201);
    expect((await request(app).patch(`/api/banners/${ban.body.data._id}`).set(auth(token))
      .send({ buttonUrl: "data:text/html,x" })).status).toBe(400);
  });
});

describe("error mapping", () => {
  test("malformed ids look missing (404)", async () => {
    expect((await request(app).get("/api/products/notanid")).status).toBe(404);
    expect((await request(app).get("/api/categories/zzz")).status).toBe(404);
  });

  test("other cast errors are 400 and report the path only", async () => {
    const { token } = await createAdmin();
    const created = await request(app).post("/api/products").set(auth(token))
      .send({ name: "Lamp", category: "Home", price: 1, image: "lamp" });
    const res = await request(app).patch(`/api/products/${created.body.data._id}`).set(auth(token)).send({ price: "abc" });
    expect(res.status).toBe(400);
    expect(res.body.errors).toContain("Invalid value for price");
    expect(JSON.stringify(res.body)).not.toContain("abc");
  });

  test("500s do not leak internals", async () => {
    const Product = require("../models/Product");
    jest.spyOn(console, "error").mockImplementation(() => {});
    jest.spyOn(Product, "find").mockImplementationOnce(() => { throw new Error("secret internals"); });
    const res = await request(app).get("/api/products");
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret internals");
    jest.restoreAllMocks();
  });
});

describe("customer search", () => {
  test("non-string role is rejected with 400", async () => {
    const { token } = await createAdmin();
    expect((await request(app).get("/api/customers?role[$ne]=zz").set(auth(token))).status).toBe(400);
  });

  test("search is truncated to 100 characters", async () => {
    const { token } = await createAdmin();
    await createUser({ name: "n".repeat(100) });
    const res = await request(app).get(`/api/customers?search=${"n".repeat(150)}`).set(auth(token));
    expect(res.body.data.map((u) => u.name)).toContain("n".repeat(100));
  });

  test("treats regex metacharacters literally", async () => {
    const { token } = await createAdmin();
    await createUser({ name: "abc" });
    const bad = await request(app).get("/api/customers?search=(").set(auth(token));
    expect(bad.status).toBe(200);
    const dot = await request(app).get("/api/customers?search=a.c").set(auth(token));
    expect(dot.body.data.map((u) => u.name)).not.toContain("abc");
    const lit = await request(app).get("/api/customers?search=ab").set(auth(token));
    expect(lit.body.data.map((u) => u.name)).toContain("abc");
  });

  test("non-string search is rejected with 400", async () => {
    const { token } = await createAdmin();
    expect((await request(app).get("/api/customers?search[$ne]=x").set(auth(token))).status).toBe(400);
  });
});
