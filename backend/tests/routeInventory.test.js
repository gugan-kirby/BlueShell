const fs                             = require("fs");
const path                           = require("path");
const app                            = require("../app");
const { authenticate, requireAdmin } = require("../middleware/auth");

/* Routers mounted behind adminOnly in app.js — every route inside is admin */
const ADMIN_ROUTERS = new Set(["customerRoutes.js", "adminRoutes.js"]);

/* Every non-admin route, with the reason it may be reached without admin.
   "public": no requirement. "self": needs authenticate. "owner": needs an owner-tagged guard. */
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
  "contactRoutes.js GET /": "self",

  /* ── Orders: per-user ── */
  /* Ownership for these is checked inside the handler (findAccessibleOrder / canAccess)
     and covered by orderPaymentOwnership.test.js */
  "orderRoutes.js POST /": "self",
  "orderRoutes.js GET /user/:userId": "owner",
  "orderRoutes.js GET /:id": "self",
  "orderRoutes.js PUT /:id/cancel": "self",
  "orderRoutes.js PATCH /:id/cancel": "self",

  /* ── Payments: per-user ── */
  "paymentRoutes.js GET /user/:userId": "owner",
  /* Ownership for these is checked inside the handler (findAccessibleOrder / canAccess)
     and covered by orderPaymentOwnership.test.js */
  "paymentRoutes.js POST /": "self",
  "paymentRoutes.js GET /:id": "self",

  /* ── Razorpay: public config; ownership checked inside the handlers (ownOnlineOrder / canAccess)
     and covered by razorpayRoutes.test.js ── */
  "razorpayRoutes.js GET /config": "public",
  "razorpayRoutes.js POST /order": "self",
  "razorpayRoutes.js POST /verify": "self",
  /* The webhook (webhookRouter): no user, authenticated by Razorpay's HMAC signature over the raw body,
     covered by razorpayRoutes.test.js */
  "razorpayRoutes.js POST /": "public",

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

/* A route file exports one router, or an object of routers (razorpayRoutes.js: { router, webhookRouter }).
   Every exported value is inventoried; a test below fails if any of them is not a router. */
function routersOf(file) {
  const mod = require(path.join(__dirname, "../routes", file));
  return typeof mod === "function" ? [mod] : Object.values(mod);
}

const isRouter = (r) => typeof r === "function" && Array.isArray(r.stack);

function routesOf(file) {
  return routersOf(file).flatMap((router) => router.stack)
    .filter((layer) => layer.route)
    .flatMap((layer) =>
      Object.keys(layer.route.methods).map((method) => ({
        key:     `${file} ${method.toUpperCase()} ${layer.route.path}`,
        guarded: layer.route.stack.some((s) => s.handle === requireAdmin),
        handles: layer.route.stack.map((s) => s.handle),
      }))
    );
}

const files = fs.readdirSync(path.join(__dirname, "../routes")).filter((f) => f.endsWith(".js") && !ADMIN_ROUTERS.has(f));

test("route files export only routers, and at least one", () => {
  for (const file of files) {
    const routers = routersOf(file);
    expect(routers.length).toBeGreaterThan(0);
    expect(routers.every(isRouter)).toBe(true);
  }
});

test("route files use no nested routers (they would hide routes from this inventory)", () => {
  for (const file of files) {
    for (const router of routersOf(file)) expect(router.stack.every((layer) => layer.route)).toBe(true);
  }
});

test("every router mounted in app.js comes from an inventoried route file", () => {
  const known = new Set(fs.readdirSync(path.join(__dirname, "../routes")).filter((f) => f.endsWith(".js")).flatMap(routersOf));
  const mounted = (app._router ?? app.router).stack.filter((l) => isRouter(l.handle)).map((l) => l.handle);
  expect(mounted.length).toBeGreaterThan(0);
  expect(mounted.filter((r) => !known.has(r))).toEqual([]);
});

const REQUIRES = {
  owner: (handles) => handles.some((h) => h.guard === "owner"),
  self:  (handles) => handles.includes(authenticate),
};

test.each(files.flatMap(routesOf).map((r) => [r.key, r.guarded, r.handles]))(
  "%s is admin-guarded or allowlisted with an enforced label",
  (key, guarded, handles) => {
    if (guarded) return;
    expect(key in NOT_ADMIN).toBe(true);
    const check = REQUIRES[NOT_ADMIN[key]];
    if (check) expect(check(handles)).toBe(true);
  }
);

test("every allowlist label is a known one", () => {
  const known = new Set(["public", ...Object.keys(REQUIRES)]);
  expect(Object.values(NOT_ADMIN).filter((label) => !known.has(label))).toEqual([]);
});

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
