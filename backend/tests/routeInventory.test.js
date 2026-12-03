const fs                             = require("fs");
const path                           = require("path");
const app                            = require("../app");
const { authenticate, requireAdmin } = require("../middleware/auth");

/* Routers mounted behind adminOnly in app.js — every route inside is admin */
const ADMIN_ROUTERS = new Set(["customerRoutes.js", "adminRoutes.js"]);

/* Every non-admin route, with the reason it may be reached without admin */
const NOT_ADMIN = {
  /* ── Auth: public entry points, authenticated self profile ── */
  "authRoutes.js POST /register": "public",
  "authRoutes.js POST /login": "public",
  "authRoutes.js GET /profile": "self",
  "authRoutes.js PUT /profile": "self",
  "authRoutes.js POST /logout": "public",

  /* ── Banners: storefront reads ── */
  "bannerRoutes.js GET /": "public",
  "bannerRoutes.js GET /:id": "public",

  /* ── Cart: per-owner (user or guest) ── */
  "cartRoutes.js GET /:userId": "owner",
  "cartRoutes.js POST /": "owner",
  "cartRoutes.js PUT /:userId/items/:productId": "owner",
  "cartRoutes.js PATCH /:userId/items/:productId": "owner",
  "cartRoutes.js PUT /:productId": "owner",
  "cartRoutes.js PATCH /:productId": "owner",
  "cartRoutes.js DELETE /clear/:userId": "owner",
  "cartRoutes.js DELETE /:userId/items/:productId": "owner",
  "cartRoutes.js POST /coupon": "owner",
  "cartRoutes.js DELETE /:productId": "owner",

  /* ── Categories: storefront reads ── */
  "categoryRoutes.js GET /": "public",
  "categoryRoutes.js GET /:id": "public",

  /* ── Contact: submissions and per-user lookup ── */
  "contactRoutes.js POST /": "public",
  "contactRoutes.js GET /": "owner",

  /* ── Orders: per-user ── */
  "orderRoutes.js POST /": "owner",
  "orderRoutes.js GET /user/:userId": "owner",
  "orderRoutes.js GET /:id": "owner",
  "orderRoutes.js PUT /:id/cancel": "owner",
  "orderRoutes.js PATCH /:id/cancel": "owner",

  /* ── Payments: per-user ── */
  "paymentRoutes.js GET /user/:userId": "owner",
  "paymentRoutes.js POST /": "owner",
  "paymentRoutes.js GET /:id": "owner",

  /* ── Products: storefront reads ── */
  "productRoutes.js GET /": "public",
  "productRoutes.js GET /all": "public",
  "productRoutes.js GET /categories": "public",
  "productRoutes.js GET /featured": "public",
  "productRoutes.js GET /best-sellers": "public",
  "productRoutes.js GET /new-arrivals": "public",
  "productRoutes.js GET /deals": "public",
  "productRoutes.js GET /:id": "public",

  /* ── Settings: storefront read ── */
  "settingsRoutes.js GET /": "public",

  /* ── Wishlist: per-owner (user or guest) ── */
  "wishlistRoutes.js GET /": "owner",
  "wishlistRoutes.js POST /": "owner",
  "wishlistRoutes.js PUT /": "owner",
  "wishlistRoutes.js PATCH /": "owner",
  "wishlistRoutes.js POST /toggle": "owner",
  "wishlistRoutes.js DELETE /clear/:userId": "owner",
  "wishlistRoutes.js DELETE /:productId": "owner",
};

function routesOf(file) {
  const router = require(path.join(__dirname, "../routes", file));
  /* A nested router.use() would hide routes from this inventory */
  expect(router.stack.every((layer) => layer.route)).toBe(true);
  return router.stack
    .filter((layer) => layer.route)
    .flatMap((layer) =>
      Object.keys(layer.route.methods).map((method) => ({
        key:     `${file} ${method.toUpperCase()} ${layer.route.path}`,
        guarded: layer.route.stack.some((s) => s.handle === requireAdmin),
      }))
    );
}

const files = fs.readdirSync(path.join(__dirname, "../routes")).filter((f) => f.endsWith(".js") && !ADMIN_ROUTERS.has(f));

test.each(files.flatMap(routesOf).map((r) => [r.key, r.guarded]))(
  "%s is admin-guarded or explicitly allowlisted",
  (key, guarded) => {
    expect(guarded || key in NOT_ADMIN).toBe(true);
  }
);

test("allowlist has no stale entries", () => {
  const live = new Set(files.flatMap(routesOf).map((r) => r.key));
  expect(Object.keys(NOT_ADMIN).filter((k) => !live.has(k))).toEqual([]);
});

test("admin-only routers are mounted directly behind authenticate + requireAdmin", () => {
  const stack = (app._router ?? app.router).stack;
  for (const file of ADMIN_ROUTERS) {
    const router = require(path.join(__dirname, "../routes", file));
    const idx = stack.findIndex((l) => l.handle === router);
    expect(idx).toBeGreaterThan(1);
    expect(stack[idx - 1].handle).toBe(requireAdmin);
    expect(stack[idx - 2].handle).toBe(authenticate);
  }
});
