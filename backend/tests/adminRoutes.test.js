const request = require("supertest");
const app     = require("../app");
const { createUser, createAdmin, auth } = require("./helpers");

const id = "64b000000000000000000000";

const ADMIN_ROUTES = [
  ["get",    "/api/admin/stats"],
  ["get",    "/api/customers"],
  ["get",    `/api/customers/${id}`],
  ["put",    `/api/customers/${id}`],
  ["patch",  `/api/customers/${id}`],
  ["delete", `/api/customers/${id}`],
  ["post",   "/api/products"],
  ["put",    `/api/products/${id}`],
  ["patch",  `/api/products/${id}`],
  ["delete", `/api/products/${id}`],
  ["get",    "/api/categories/all"],
  ["post",   "/api/categories"],
  ["put",    `/api/categories/${id}`],
  ["patch",  `/api/categories/${id}`],
  ["delete", `/api/categories/${id}`],
  ["get",    "/api/banners/all"],
  ["post",   "/api/banners"],
  ["put",    `/api/banners/${id}`],
  ["patch",  `/api/banners/${id}`],
  ["delete", `/api/banners/${id}`],
  ["put",    "/api/settings"],
  ["get",    "/api/orders"],
  ["put",    `/api/orders/${id}/status`],
  ["patch",  `/api/orders/${id}/status`],
  ["delete", `/api/orders/${id}`],
  ["get",    "/api/payments/all"],
  ["patch",  `/api/payments/${id}/verify`],
  ["put",    `/api/payments/${id}/status`],
  ["patch",  `/api/payments/${id}/status`],
  ["get",    "/api/cart"],
  ["get",    "/api/wishlist/all"],
  ["get",    "/api/contact/all"],
];

describe.each(ADMIN_ROUTES)("%s %s", (method, path) => {
  test("401 for anonymous callers", async () => {
    expect((await request(app)[method](path)).status).toBe(401);
  });

  test("403 for regular users", async () => {
    const { token } = await createUser();
    expect((await request(app)[method](path).set(auth(token))).status).toBe(403);
  });

  test("passes the guard for admins", async () => {
    const { token } = await createAdmin();
    const res = await request(app)[method](path).set(auth(token));
    expect([401, 403]).not.toContain(res.status);
    expect(res.body.message ?? "").not.toMatch(/^Route .* not found$/);
  });
});

test("admin can create a product end to end", async () => {
  const { token } = await createAdmin();
  const res = await request(app)
    .post("/api/products")
    .set(auth(token))
    .send({ name: "Lamp", category: "Home", price: 999, image: "https://example.com/lamp.jpg" });
  expect(res.status).toBe(201);
});

test("storefront reads stay public", async () => {
  for (const path of ["/api/products", "/api/categories", "/api/banners", "/api/settings"]) {
    expect((await request(app).get(path)).status).toBe(200);
  }
});
