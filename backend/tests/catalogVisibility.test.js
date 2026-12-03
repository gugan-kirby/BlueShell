const request               = require("supertest");
const app                   = require("../app");
const Product               = require("../models/Product");
const Category              = require("../models/Category");
const Banner                = require("../models/Banner");
const { createAdmin, auth } = require("./helpers");

async function seed() {
  const live = await Product.create({ name: "Live", category: "Home", price: 1, image: "a" });
  const off  = await Product.create({ name: "Off", category: "Home", price: 1, image: "b", status: "Disabled" });
  const cat  = await Category.create({ name: "Hidden", status: "Disabled" });
  const ban  = await Banner.create({ title: "Hidden", image: "a", status: "Disabled" });
  return { live, off, cat, ban };
}
const names = (res) => res.body.data.products.map((p) => p.name);

describe("public product list", () => {
  test.each(["All", "Disabled"])("anonymous ?status=%s never returns disabled products", async (status) => {
    await seed();
    const res = await request(app).get(`/api/products?status=${status}`);
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(["Live"]);
  });

  test("admin ?status=All includes disabled, ?status=Disabled only disabled", async () => {
    await seed();
    const { token } = await createAdmin();
    expect(names(await request(app).get("/api/products?status=All").set(auth(token))).sort()).toEqual(["Live", "Off"]);
    expect(names(await request(app).get("/api/products?status=Disabled").set(auth(token)))).toEqual(["Off"]);
  });

  test("admin without status still sees only active", async () => {
    await seed();
    const { token } = await createAdmin();
    expect(names(await request(app).get("/api/products").set(auth(token)))).toEqual(["Live"]);
  });

  test("garbage paging falls back to defaults", async () => {
    await seed();
    for (const q of ["page=-5", "limit=0", "page=abc&limit=xyz", "limit=100000", "page=1.5"]) {
      const res = await request(app).get(`/api/products?${q}`);
      expect(res.status).toBe(200);
      expect(res.body.data.page).toBeGreaterThanOrEqual(1);
      expect(Number.isInteger(res.body.data.page)).toBe(true);
    }
  });

  test("limit is capped at 100", async () => {
    await Product.insertMany(Array.from({ length: 105 }, (_, i) => ({ name: `P${i}`, category: "Home", price: 1, image: "a" })));
    const res = await request(app).get("/api/products?limit=100000");
    expect(res.body.data.products).toHaveLength(100);
  });

  test("non-string status or search is a 400", async () => {
    expect((await request(app).get("/api/products?status[$ne]=x")).status).toBe(400);
    expect((await request(app).get("/api/products?search[$ne]=x")).status).toBe(400);
  });
});

describe("public GET /:id hides inactive items", () => {
  test("products", async () => {
    const { live, off } = await seed();
    const { token } = await createAdmin();
    expect((await request(app).get(`/api/products/${live._id}`)).status).toBe(200);
    expect((await request(app).get(`/api/products/${off._id}`)).status).toBe(404);
    expect((await request(app).get(`/api/products/${off._id}`).set(auth(token))).status).toBe(200);
  });

  test("categories", async () => {
    const { cat } = await seed();
    const { token } = await createAdmin();
    expect((await request(app).get(`/api/categories/${cat._id}`)).status).toBe(404);
    expect((await request(app).get(`/api/categories/${cat._id}`).set(auth(token))).status).toBe(200);
  });

  test("banners", async () => {
    const { ban } = await seed();
    const { token } = await createAdmin();
    expect((await request(app).get(`/api/banners/${ban._id}`)).status).toBe(404);
    expect((await request(app).get(`/api/banners/${ban._id}`).set(auth(token))).status).toBe(200);
  });
});
