# Security Hardening Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Move every authorization decision to the server (JWT + role/ownership checks), validate URL-bearing input, and escape all dynamic HTML on the frontend, so the public BlueShell API can no longer be driven by anonymous callers or used to plant stored XSS.

**Architecture:** Additive changes to the existing Express app. A new `app.js` (exported, testable) is split from `server.js` (connect + listen). Auth lives in `middleware/auth.js` (`authenticate`, `optionalAuth`, `requireAdmin`, `adminOnly`); per-user data access lives in `middleware/owner.js`. Routes keep their current URLs and response envelopes so the frontend keeps working; the frontend's single `apiFetch` gains a Bearer header. The layered restructure (controllers/services) is a separate follow-up plan.

**Tech Stack:** Node 22, Express 4, Mongoose 8, `jsonwebtoken` 9, `express-rate-limit` 7; tests with Jest 29, Supertest 7, `mongodb-memory-server` 10 (verified to run on this machine, darwin arm64).

---

## Context (read before starting)

Findings this plan fixes, all verified by reading the code on 2026-12-02:

| # | Problem | Where |
|---|---|---|
| 1 | No authentication on any route; admin UI is gated only by `user.role` in localStorage | `backend/server.js`, `frontend/admin-dashboard.html:258` |
| 2 | Profile read/update trusts `userId` from query/body → read or reset any user's profile/password | `backend/routes/authRoutes.js:70-113` |
| 3 | Cart, wishlist, orders, payments, contact all trust a client-supplied `userId` | `backend/routes/{cart,wishlist,order,payment,contact}Routes.js` |
| 4 | URL fields (`image`, `buttonUrl`) accept `javascript:` / attribute-breaking values | `backend/models/{Product,Banner,Category}.js` |
| 5 | Unescaped interpolation into `innerHTML` across the storefront and admin | `frontend/shared.js:398-434,615-672`, `home.js:44-84`, `deals.js:54-60`, `categories.js:29-33`, `best-sellers.js:53-57`, `account.js`, `admin-dashboard.html` |
| 6 | Customer search builds `$regex` from raw input (ReDoS / 500 on `(`) | `backend/routes/customerRoutes.js:13-17` |
| 7 | No brute-force protection on login | `backend/routes/authRoutes.js:41` |

Facts that shape the design:

- Guests have carts/wishlists keyed by a browser-generated id `guest_<base36>` (`frontend/shared.js:52-63`). Signed-in users are keyed by their Mongo `_id`. Guest support must keep working.
- Every frontend API call goes through `apiFetch` in `frontend/shared.js:16-27`, so one change there carries the token everywhere.
- `apiFetch` returns `body.data` when present, else the whole body; login/register responses have no `data` key, so the frontend reads `res.user` (and will read `res.token`).
- The frontend never changes passwords through `PUT /auth/profile` (`frontend/account.js:609-626`), so requiring `currentPassword` there breaks nothing.
- Product `image` values are either `http(s)` URLs or short keys like `watch1` (`backend/seed.js:63+`); banner `buttonUrl` values are relative like `categories.html?cat=Home` (`backend/seed.js:152-188`). The URL validator must accept both.

**Decision — Bearer token in localStorage, not an httpOnly cookie.** The frontend calls an absolute `API_BASE` (`http://localhost:5000/api`) and may be served from another origin (Live Server), where cookies need `credentials`/CORS changes and CSRF protection. A Bearer header works for both setups. The tradeoff (an XSS could read the token) is addressed by Task 11 eliminating the XSS sinks. Recorded as ADR-0001 in Task 12.

## Conventions

- Branch: `fix/security-hardening` created from `origin/dev` (**prerequisite:** PR #1 "import initial BlueShell codebase" merged into `dev`).
- Commits: one per task, Conventional Commits, authored with the repo-local identity already configured. No AI/tool attribution in messages.
- All commands run from `backend/` unless stated.
- `afterEach` wipes the DB, so every test creates its own users.

## File Structure

| File | Status | Responsibility |
|---|---|---|
| `backend/app.js` | Create | Build and export the Express app (middleware, routes, static, errors). No DB connect, no listen. |
| `backend/server.js` | Modify | Validate config, connect DB, `app.listen`. |
| `backend/config/env.js` | Create | Single source of configuration; throws on missing required vars. |
| `backend/config/db.js` | Modify | Read URI from `config/env`. |
| `backend/utils/token.js` | Create | `signToken(user)`, `verifyToken(token)`. |
| `backend/utils/url.js` | Create | `isSafeUrl`, `urlValidator` (Mongoose validator). |
| `backend/utils/regex.js` | Create | `escapeRegex`. |
| `backend/middleware/auth.js` | Create | `authenticate`, `optionalAuth`, `requireAdmin`, `adminOnly`. |
| `backend/middleware/owner.js` | Create | `resolveOwnerId`, `ownerFrom`, `requireSelfOrAdmin`, `canAccess`. |
| `backend/middleware/rateLimit.js` | Create | `authLimiter`. |
| `backend/routes/*.js` | Modify | Apply middleware; replace client-supplied ids with `req.user` / `req.ownerId`. |
| `backend/models/{Product,Banner,Category}.js` | Modify | Attach `urlValidator`. |
| `backend/tests/setup.js` | Create | In-memory Mongo lifecycle + test env. |
| `backend/tests/helpers.js` | Create | `createUser`, `createAdmin`, `auth`. |
| `backend/tests/*.test.js` | Create | One file per concern (see tasks). |
| `frontend/shared.js` | Modify | Token storage, Bearer header, 401 handling, `safeUrl`, escaping in shared renderers. |
| `frontend/{home,deals,categories,best-sellers,account}.js`, `frontend/admin-dashboard.html` | Modify | Escape every dynamic value. |
| `backend/.env.example`, `backend/BlueShell.postman_collection.json`, `README.md`, `docs/adr/0001-auth-bearer-jwt.md` | Modify/Create | Docs and tooling. |

---

### Task 1: Test harness and app/server split

**Files:**
- Modify: `backend/package.json`
- Create: `backend/config/env.js`, `backend/app.js`, `backend/tests/setup.js`, `backend/tests/health.test.js`
- Modify: `backend/server.js`, `backend/config/db.js`

- [ ] **Step 1: Create the branch and install dependencies**

```bash
git fetch origin && git switch -c fix/security-hardening origin/dev
cd backend
npm install jsonwebtoken@9 express-rate-limit@7
npm install --save-dev jest@29 supertest@7 mongodb-memory-server@10
```

- [ ] **Step 2: Add scripts and Jest config to `backend/package.json`**

Set `"scripts"` and add a top-level `"jest"` key:

```json
"scripts": {
  "start": "node server.js",
  "dev": "nodemon server.js",
  "seed": "node seed.js",
  "test": "jest --runInBand",
  "test:watch": "jest --watch --runInBand"
},
"jest": {
  "testEnvironment": "node",
  "setupFilesAfterEnv": ["<rootDir>/tests/setup.js"],
  "testTimeout": 30000
}
```

- [ ] **Step 3: Create `backend/config/env.js`**

```js
require("dotenv").config();

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/* Getters so tests can set process.env before first read */
module.exports = {
  get port()         { return Number(process.env.PORT) || 5000; },
  get mongoUri()     { return required("MONGO_URI"); },
  get jwtSecret()    { return required("JWT_SECRET"); },
  get jwtExpiresIn() { return process.env.JWT_EXPIRES_IN || "7d"; },
};
```

- [ ] **Step 4: Create `backend/tests/setup.js`**

```js
process.env.JWT_SECRET = "test-secret";

const mongoose = require("mongoose");
const { MongoMemoryServer } = require("mongodb-memory-server");

let mongod;

beforeAll(async () => {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
});

afterEach(async () => {
  const { collections } = mongoose.connection;
  await Promise.all(Object.values(collections).map((c) => c.deleteMany({})));
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongod.stop();
});
```

- [ ] **Step 5: Write the failing test `backend/tests/health.test.js`**

```js
const request = require("supertest");
const app = require("../app");

test("GET /api/health reports the API is up", async () => {
  const res = await request(app).get("/api/health");
  expect(res.status).toBe(200);
  expect(res.body.success).toBe(true);
});

test("unknown /api route returns JSON 404", async () => {
  const res = await request(app).get("/api/nope");
  expect(res.status).toBe(404);
  expect(res.body.success).toBe(false);
});
```

- [ ] **Step 6: Run it to verify it fails**

Run: `npm test -- tests/health.test.js`
Expected: FAIL — `Cannot find module '../app'`.

- [ ] **Step 7: Create `backend/app.js`**

Move everything from `server.js` except dotenv, `connectDB()` and `app.listen`:

```js
const path           = require("path");
const express        = require("express");
const cors           = require("cors");
const productRoutes  = require("./routes/productRoutes");
const authRoutes     = require("./routes/authRoutes");
const orderRoutes    = require("./routes/orderRoutes");
const cartRoutes     = require("./routes/cartRoutes");
const wishlistRoutes = require("./routes/wishlistRoutes");
const contactRoutes  = require("./routes/contactRoutes");
const paymentRoutes  = require("./routes/paymentRoutes");
const bannerRoutes   = require("./routes/bannerRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const customerRoutes = require("./routes/customerRoutes");
const adminRoutes    = require("./routes/adminRoutes");

const app = express();
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");

/* ── Middleware ── */
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "5mb" }));

/* ── Serve frontend static files ── */
app.use(express.static(FRONTEND_DIR));

/* ── API Routes ── */
app.use("/api/products",   productRoutes);
app.use("/api/auth",       authRoutes);
app.use("/api/orders",     orderRoutes);
app.use("/api/cart",       cartRoutes);
app.use("/api/wishlist",   wishlistRoutes);
app.use("/api/contact",    contactRoutes);
app.use("/api/payments",   paymentRoutes);
app.use("/api/banners",    bannerRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/settings",   settingsRoutes);
app.use("/api/customers",  customerRoutes);
app.use("/api/admin",      adminRoutes);

/* ── Health check ── */
const health = (req, res) => {
  res.json({ success: true, message: "BlueShell API is running 🚀", version: "2.0.0" });
};
app.get("/api", health);
app.get("/api/health", health);

/* ── Serve index.html for the root and non-API routes ── */
app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

/* ── 404 handler ── */
app.use((req, res) => {
  if (req.originalUrl.startsWith("/api")) {
    return res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
  }
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

/* ── Global error handler ── */
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({ success: false, message: err.message || "Internal Server Error" });
});

module.exports = app;
```

(The health payload drops the old `auth: "No JWT ..."` field, which would be false after this plan.)

- [ ] **Step 8: Replace `backend/server.js`**

```js
const config    = require("./config/env");
const connectDB = require("./config/db");
const app       = require("./app");

/* Fail fast on missing configuration before accepting traffic */
config.mongoUri;
config.jwtSecret;

connectDB();
app.listen(config.port, () => console.log(`🚀 Server running on http://localhost:${config.port}`));
```

- [ ] **Step 9: Point `backend/config/db.js` at config**

Replace `mongoose.connect(process.env.MONGO_URI)` with `mongoose.connect(config.mongoUri)` and add `const config = require("./env");` under the mongoose import.

- [ ] **Step 10: Add `JWT_SECRET` to env files**

Append to `backend/.env.example`:

```
# Long random string; generate with: node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"
JWT_SECRET=change-me
JWT_EXPIRES_IN=7d
```

Add a real generated `JWT_SECRET` to the local (gitignored) `backend/.env`.

- [ ] **Step 11: Run tests and the server**

Run: `npm test -- tests/health.test.js` → Expected: 2 passed.
Run: `node -e "require('./app')" && echo ok` → Expected: `ok` (app loads without DB).

- [ ] **Step 12: Commit**

```bash
git add package.json package-lock.json app.js server.js config tests .env.example
git commit -m "test(backend): add Jest/Supertest harness and split app from server"
```

---

### Task 2: Issue JWTs on login and register

**Files:**
- Create: `backend/utils/token.js`, `backend/tests/helpers.js`, `backend/tests/auth.test.js`
- Modify: `backend/routes/authRoutes.js:28-32,54-63`

- [ ] **Step 1: Write the failing test `backend/tests/auth.test.js`**

```js
const request = require("supertest");
const app = require("../app");
const { verifyToken } = require("../utils/token");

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
    await request(app).post("/api/auth/register").send(creds);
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
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/auth.test.js`
Expected: FAIL — `Cannot find module '../utils/token'`.

- [ ] **Step 3: Create `backend/utils/token.js`**

```js
const jwt    = require("jsonwebtoken");
const config = require("../config/env");

/* Token carries only the user id; role is re-read from the DB on every request
   so demotions and deletions take effect immediately. */
function signToken(user) {
  return jwt.sign({ sub: String(user._id) }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: "HS256",
  });
}

function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
}

module.exports = { signToken, verifyToken };
```

- [ ] **Step 4: Return tokens from `backend/routes/authRoutes.js`**

Add at the top: `const { signToken } = require("../utils/token");`

In `/register`, change the response to:

```js
    res.status(201).json({
      success: true,
      message: "Registration successful",
      token:   signToken(user),
      user:    user.toSafeJSON(),
    });
```

In `/login`, change the response to:

```js
    res.json({
      success: true,
      message: "Login successful",
      token:   signToken(user),
      user: {
        _id:   user._id,
        name:  user.name,
        email: user.email,
        role:  user.role,
      },
    });
```

- [ ] **Step 5: Create `backend/tests/helpers.js`** (used from Task 3 on)

```js
const User = require("../models/User");
const { signToken } = require("../utils/token");

let seq = 0;

async function createUser(overrides = {}) {
  seq += 1;
  const user = await User.create({
    name: `User ${seq}`,
    email: `user${seq}@test.com`,
    password: "secret123",
    role: "user",
    ...overrides,
  });
  return { user, token: signToken(user) };
}

const createAdmin = (overrides = {}) => createUser({ role: "admin", ...overrides });

const auth = (token) => ({ Authorization: `Bearer ${token}` });

module.exports = { createUser, createAdmin, auth };
```

- [ ] **Step 6: Run tests**

Run: `npm test` → Expected: all pass (health + auth).

- [ ] **Step 7: Commit**

```bash
git add utils/token.js routes/authRoutes.js tests/helpers.js tests/auth.test.js
git commit -m "feat(auth): issue signed JWTs on login and register"
```

---

### Task 3: Authentication and role middleware

**Files:**
- Create: `backend/middleware/auth.js`, `backend/tests/authMiddleware.test.js`

- [ ] **Step 1: Write the failing test `backend/tests/authMiddleware.test.js`**

```js
const express = require("express");
const request = require("supertest");
const { authenticate, optionalAuth, adminOnly } = require("../middleware/auth");
const User = require("../models/User");
const { createUser, createAdmin, auth } = require("./helpers");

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
});

describe("adminOnly", () => {
  const app = appWith(...adminOnly);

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
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/authMiddleware.test.js`
Expected: FAIL — `Cannot find module '../middleware/auth'`.

- [ ] **Step 3: Create `backend/middleware/auth.js`**

```js
const User = require("../models/User");
const { verifyToken } = require("../utils/token");

function readBearer(req) {
  const [scheme, token] = (req.headers.authorization || "").split(" ");
  return scheme === "Bearer" && token ? token : null;
}

/* Only JWT errors mean "not authenticated"; DB errors must propagate as 500s */
function decode(token) {
  try {
    return verifyToken(token);
  } catch {
    return null;
  }
}

async function loadUser(token) {
  const payload = decode(token);
  return payload ? User.findById(payload.sub) : null;
}

/* Requires a valid token; sets req.user to the current User document */
async function authenticate(req, res, next) {
  try {
    const token = readBearer(req);
    if (!token) return res.status(401).json({ success: false, message: "Authentication required" });
    const user = await loadUser(token);
    if (!user) return res.status(401).json({ success: false, message: "Invalid or expired session" });
    req.user = user;
    next();
  } catch (err) {
    next(err);
  }
}

/* Sets req.user when a valid token is present; never rejects (guest flows) */
async function optionalAuth(req, res, next) {
  try {
    const token = readBearer(req);
    if (token) req.user = (await loadUser(token)) || undefined;
    next();
  } catch (err) {
    next(err);
  }
}

/* Must run after authenticate */
function requireAdmin(req, res, next) {
  if (req.user?.role !== "admin") {
    return res.status(403).json({ success: false, message: "Admin access required" });
  }
  next();
}

const adminOnly = [authenticate, requireAdmin];

module.exports = { authenticate, optionalAuth, requireAdmin, adminOnly };
```

- [ ] **Step 4: Run tests**

Run: `npm test` → Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add middleware/auth.js tests/authMiddleware.test.js
git commit -m "feat(auth): add authenticate, optionalAuth and requireAdmin middleware"
```

---

### Task 4: Profile endpoints use the authenticated user

**Files:**
- Modify: `backend/routes/authRoutes.js:68-113`
- Create: `backend/tests/profile.test.js`

- [ ] **Step 1: Write the failing test `backend/tests/profile.test.js`**

```js
const request = require("supertest");
const app = require("../app");
const User = require("../models/User");
const { createUser, auth } = require("./helpers");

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
  });
});

describe("PUT /api/auth/profile", () => {
  test("cannot modify another user via body.userId", async () => {
    const me = await createUser();
    const victim = await createUser({ name: "Victim" });
    const res = await request(app)
      .put("/api/auth/profile")
      .set(auth(me.token))
      .send({ userId: String(victim.user._id), name: "Hacked" });
    expect(res.status).toBe(200);
    expect(res.body.data.email).toBe(me.user.email);
    expect((await User.findById(victim.user._id)).name).toBe("Victim");
  });

  test("password change requires the current password", async () => {
    const me = await createUser();
    const res = await request(app).put("/api/auth/profile").set(auth(me.token)).send({ password: "newpass123" });
    expect(res.status).toBe(400);
  });

  test("password change rejects a wrong current password", async () => {
    const me = await createUser();
    const res = await request(app)
      .put("/api/auth/profile")
      .set(auth(me.token))
      .send({ password: "newpass123", currentPassword: "wrong-one" });
    expect(res.status).toBe(400);
  });

  test("password change succeeds with the correct current password", async () => {
    const me = await createUser();
    const res = await request(app)
      .put("/api/auth/profile")
      .set(auth(me.token))
      .send({ password: "newpass123", currentPassword: "secret123" });
    expect(res.status).toBe(200);
    const login = await request(app).post("/api/auth/login").send({ email: me.user.email, password: "newpass123" });
    expect(login.status).toBe(200);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/profile.test.js`
Expected: FAIL — GET without token returns 404/500 instead of 401; IDOR test modifies the victim.

- [ ] **Step 3: Rewrite the profile handlers in `backend/routes/authRoutes.js`**

Add: `const { authenticate } = require("../middleware/auth");`

Replace the `GET /profile` and `PUT /profile` handlers with:

```js
/* GET /api/auth/profile — the signed-in user's profile */
router.get("/profile", authenticate, (req, res) => {
  res.json({ success: true, message: "Profile loaded", data: req.user.toSafeJSON() });
});

/* PUT /api/auth/profile — update the signed-in user
   Body: { name?, phone?, address?, password?, currentPassword? } */
router.put("/profile", authenticate, async (req, res) => {
  try {
    const { name, phone, address, password, currentPassword } = req.body;
    const user = req.user;

    if (name) user.name = name;
    if (phone !== undefined) user.phone = phone;
    if (address) {
      user.address = {
        street:  address.street  ?? user.address.street,
        city:    address.city    ?? user.address.city,
        state:   address.state   ?? user.address.state,
        pincode: address.pincode ?? user.address.pincode,
      };
    }
    if (password) {
      if (!currentPassword || !(await user.matchPassword(currentPassword))) {
        return res.status(400).json({ success: false, message: "Current password is incorrect" });
      }
      if (String(password).length < 6) {
        return res.status(400).json({ success: false, message: "Password must be at least 6 characters" });
      }
      user.password = password; /* hashed by pre-save hook */
    }

    await user.save();
    res.json({ success: true, message: "Profile updated", data: user.toSafeJSON() });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
```

- [ ] **Step 4: Run tests**

Run: `npm test` → Expected: all pass.

- [ ] **Step 5: Commit**

```bash
git add routes/authRoutes.js tests/profile.test.js
git commit -m "fix(auth): bind profile endpoints to the authenticated user"
```

---

### Task 5: Require admin on every admin route

**Files:**
- Modify: `backend/app.js` (mount lines for `/api/customers`, `/api/admin`)
- Modify: `backend/routes/productRoutes.js`, `categoryRoutes.js`, `bannerRoutes.js`, `settingsRoutes.js`, `orderRoutes.js`, `paymentRoutes.js`, `cartRoutes.js`, `wishlistRoutes.js`, `contactRoutes.js`
- Create: `backend/tests/adminRoutes.test.js`

- [ ] **Step 1: Write the failing test `backend/tests/adminRoutes.test.js`**

```js
const request = require("supertest");
const app = require("../app");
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
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/adminRoutes.test.js`
Expected: FAIL — anonymous requests get 200/400/404 instead of 401.

- [ ] **Step 3: Guard whole routers in `backend/app.js`**

Add `const { adminOnly } = require("./middleware/auth");` and change the two mounts:

```js
app.use("/api/customers",  ...adminOnly, customerRoutes);
app.use("/api/admin",      ...adminOnly, adminRoutes);
```

- [ ] **Step 4: Guard individual routes**

In each file below add `const { adminOnly } = require("../middleware/auth");` after the model imports, then insert `...adminOnly,` as the first handler argument on exactly these registrations:

| File | Registrations to guard |
|---|---|
| `productRoutes.js` | `router.post("/", …)`, `router.put("/:id", …)`, `router.patch("/:id", …)`, `router.delete("/:id", …)` |
| `categoryRoutes.js` | `router.get("/all", …)`, `router.post("/", …)`, `router.put("/:id", …)`, `router.patch("/:id", …)`, `router.delete("/:id", …)` |
| `bannerRoutes.js` | `router.get("/all", …)`, `router.post("/", …)`, `router.put("/:id", …)`, `router.patch("/:id", …)`, `router.delete("/:id", …)` |
| `settingsRoutes.js` | `router.put("/", …)` |
| `orderRoutes.js` | `router.get("/", …)`, `router.put("/:id/status", …)`, `router.patch("/:id/status", …)`, `router.delete("/:id", …)` |
| `paymentRoutes.js` | `router.get("/all", …)`, `router.patch("/:id/verify", …)`, `router.put("/:id/status", …)`, `router.patch("/:id/status", …)` |
| `cartRoutes.js` | `router.get("/", …)` |
| `wishlistRoutes.js` | `router.get("/all", …)` |
| `contactRoutes.js` | `router.get("/all", …)` |

Example (productRoutes.js):

```js
router.post("/", ...adminOnly, async (req, res) => {
// …
router.put("/:id", ...adminOnly, updateProduct);
router.patch("/:id", ...adminOnly, updateProduct);
// …
router.delete("/:id", ...adminOnly, async (req, res) => {
```

- [ ] **Step 5: Run tests**

Run: `npm test` → Expected: all pass (32 routes × 3 cases + 2).

- [ ] **Step 6: Commit**

```bash
git add app.js routes tests/adminRoutes.test.js
git commit -m "fix(api): require admin role on all admin endpoints"
```

---

### Task 6: Cart and wishlist ownership

**Files:**
- Create: `backend/middleware/owner.js`, `backend/tests/cartWishlistOwnership.test.js`
- Modify: `backend/routes/cartRoutes.js`, `backend/routes/wishlistRoutes.js`

Rule: a signed-in caller always acts on their own id (a different claimed id → 403). An anonymous caller may only use a `guest_*` id (a real user id → 401).

- [ ] **Step 1: Write the failing test `backend/tests/cartWishlistOwnership.test.js`**

```js
const request = require("supertest");
const app = require("../app");
const Product = require("../models/Product");
const { createUser, auth } = require("./helpers");

const GUEST = "guest_abc123xyz";
let product;

beforeEach(async () => {
  product = await Product.create({ name: "Mug", category: "Home", price: 300, image: "mug" });
});

describe("cart", () => {
  test("guest can add to and read their own guest cart", async () => {
    const add = await request(app).post("/api/cart").send({ userId: GUEST, productId: String(product._id) });
    expect(add.status).toBe(201);
    const read = await request(app).get(`/api/cart/${GUEST}`);
    expect(read.body.data.itemCount).toBe(1);
  });

  test("anonymous caller cannot read a real user's cart", async () => {
    const victim = await createUser();
    expect((await request(app).get(`/api/cart/${victim.user._id}`)).status).toBe(401);
  });

  test("signed-in user cannot read another user's cart", async () => {
    const me = await createUser();
    const victim = await createUser();
    const res = await request(app).get(`/api/cart/${victim.user._id}`).set(auth(me.token));
    expect(res.status).toBe(403);
  });

  test("signed-in user cannot write into another user's cart", async () => {
    const me = await createUser();
    const victim = await createUser();
    const res = await request(app)
      .post("/api/cart")
      .set(auth(me.token))
      .send({ userId: String(victim.user._id), productId: String(product._id) });
    expect(res.status).toBe(403);
  });

  test("signed-in user reads their own cart", async () => {
    const me = await createUser();
    await request(app).post("/api/cart").set(auth(me.token)).send({ userId: String(me.user._id), productId: String(product._id) });
    const res = await request(app).get(`/api/cart/${me.user._id}`).set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.data.itemCount).toBe(1);
  });

  test("rejects non-positive quantities on add", async () => {
    const res = await request(app).post("/api/cart").send({ userId: GUEST, productId: String(product._id), quantity: -3 });
    expect(res.status).toBe(400);
  });
});

describe("wishlist", () => {
  test("signed-in user cannot toggle another user's wishlist", async () => {
    const me = await createUser();
    const victim = await createUser();
    const res = await request(app)
      .post("/api/wishlist/toggle")
      .set(auth(me.token))
      .send({ userId: String(victim.user._id), productId: String(product._id) });
    expect(res.status).toBe(403);
  });

  test("anonymous caller cannot read a real user's wishlist", async () => {
    const victim = await createUser();
    expect((await request(app).get(`/api/wishlist?userId=${victim.user._id}`)).status).toBe(401);
  });

  test("guest can toggle their own wishlist", async () => {
    const res = await request(app).post("/api/wishlist/toggle").send({ userId: GUEST, productId: String(product._id) });
    expect(res.status).toBe(200);
    expect(res.body.added).toBe(true);
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/cartWishlistOwnership.test.js`
Expected: FAIL — cross-user reads return 200.

- [ ] **Step 3: Create `backend/middleware/owner.js`**

```js
/* Guest ids are generated in the browser: "guest_" + base36 time + random */
const GUEST_ID = /^guest_[a-z0-9]{6,40}$/;

const OWNER_ERRORS = {
  401: "Please sign in to continue",
  403: "You can only access your own data",
};

/* Decide whose cart/wishlist a request may touch.
   - Signed in: always the token's user; a different claimed id is rejected.
   - Anonymous: only ids in the guest_* namespace, never a real user id. */
function resolveOwnerId(req, claimedId) {
  if (req.user) {
    const self = String(req.user._id);
    if (claimedId && String(claimedId) !== self) return { error: 403 };
    return { ownerId: self };
  }
  if (claimedId && GUEST_ID.test(String(claimedId))) return { ownerId: String(claimedId) };
  return { error: 401 };
}

/* Middleware factory: pick(req) returns the client-claimed id; sets req.ownerId */
function ownerFrom(pick) {
  return (req, res, next) => {
    const { ownerId, error } = resolveOwnerId(req, pick(req));
    if (error) return res.status(error).json({ success: false, message: OWNER_ERRORS[error] });
    req.ownerId = ownerId;
    next();
  };
}

/* For authenticated routes addressed by a user id param (orders/payments) */
function canAccess(user, ownerId) {
  return user.role === "admin" || String(user._id) === String(ownerId);
}

function requireSelfOrAdmin(param) {
  return (req, res, next) => {
    if (canAccess(req.user, req.params[param])) return next();
    res.status(403).json({ success: false, message: OWNER_ERRORS[403] });
  };
}

module.exports = { resolveOwnerId, ownerFrom, canAccess, requireSelfOrAdmin };
```

- [ ] **Step 4: Apply ownership in `backend/routes/cartRoutes.js`**

Add imports:

```js
const { optionalAuth } = require("../middleware/auth");
const { ownerFrom }    = require("../middleware/owner");

const fromParam = ownerFrom((req) => req.params.userId);
const fromBody  = ownerFrom((req) => req.body?.userId);
const fromQuery = ownerFrom((req) => req.query.userId || req.body?.userId);
```

Then for each handler, insert the middleware and replace every read of the client id with `req.ownerId`:

| Registration | Middleware | Replace |
|---|---|---|
| `router.get("/:userId", …)` | `optionalAuth, fromParam,` | `req.params.userId` → `req.ownerId` |
| `router.post("/", …)` | `optionalAuth, fromBody,` | `userId` (from body) → `req.ownerId`; remove `userId` from the required-field check |
| `router.put/patch("/:userId/items/:productId", updateCartItem)` | `optionalAuth, fromParam,` | inside `updateCartItem`: `req.params.userId` → `req.ownerId` |
| `router.put/patch("/:productId", updateCartItemAlias)` | `optionalAuth, fromQuery,` | delete `updateCartItemAlias`; register `updateCartItem` directly |
| `router.delete("/clear/:userId", …)` | `optionalAuth, fromParam,` | `req.params.userId` → `req.ownerId` |
| `router.delete("/:userId/items/:productId", …)` | `optionalAuth, fromParam,` | `req.params.userId` → `req.ownerId` |
| `router.post("/coupon", …)` | `optionalAuth, fromBody,` | `userId` → `req.ownerId` |
| `router.delete("/:productId", …)` | `optionalAuth, fromQuery,` | remove the local `userId` lookup and its 400; use `req.ownerId` |

Add quantity validation at the top of the `POST /` handler body, after destructuring:

```js
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return res.status(400).json({ success: false, message: "Quantity must be a whole number between 1 and 99" });
    }
```

and use `qty` instead of `Number(quantity)` below it. Example of the finished add handler head:

```js
router.post("/", optionalAuth, fromBody, async (req, res) => {
  try {
    const { productId, quantity = 1 } = req.body;
    if (!productId) {
      return res.status(400).json({ success: false, message: "productId is required" });
    }
    const qty = Number(quantity);
    if (!Number.isInteger(qty) || qty < 1 || qty > 99) {
      return res.status(400).json({ success: false, message: "Quantity must be a whole number between 1 and 99" });
    }
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });

    let cart = await Cart.findOne({ user: req.ownerId });
    if (!cart) cart = new Cart({ user: req.ownerId, items: [] });
    // …unchanged, using qty and req.ownerId
```

- [ ] **Step 5: Apply ownership in `backend/routes/wishlistRoutes.js`**

Same imports and helpers as Step 4, then:

| Registration | Middleware | Replace |
|---|---|---|
| `router.get("/", …)` | `optionalAuth, fromQuery,` | `req.query.userId` → `req.ownerId`; remove the 400 check |
| `router.post("/", …)` | `optionalAuth, fromBody,` | `userId` → `req.ownerId`; required check only `productId` |
| `router.put/patch("/", updateWishlist)` | `optionalAuth, fromBody,` | inside `updateWishlist`: `userId` → `req.ownerId`; remove its 400 |
| `router.post("/toggle", …)` | `optionalAuth, fromBody,` | `userId` → `req.ownerId`; required check only `productId` |
| `router.delete("/clear/:userId", …)` | `optionalAuth, fromParam,` | `req.params.userId` → `req.ownerId` |
| `router.delete("/:productId", …)` | `optionalAuth, fromQuery,` | remove local `userId` and its 400; use `req.ownerId`; replace the two `var items` with `let items = [];` declared before the `if` |

- [ ] **Step 6: Run tests**

Run: `npm test` → Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add middleware/owner.js routes/cartRoutes.js routes/wishlistRoutes.js tests/cartWishlistOwnership.test.js
git commit -m "fix(api): enforce cart and wishlist ownership for users and guests"
```

---

### Task 7: Order, payment and contact ownership

**Files:**
- Modify: `backend/routes/orderRoutes.js`, `backend/routes/paymentRoutes.js`, `backend/routes/contactRoutes.js`
- Create: `backend/tests/orderPaymentOwnership.test.js`

- [ ] **Step 1: Write the failing test `backend/tests/orderPaymentOwnership.test.js`**

```js
const request = require("supertest");
const app = require("../app");
const Product = require("../models/Product");
const Order = require("../models/Order");
const Contact = require("../models/Contact");
const { createUser, createAdmin, auth } = require("./helpers");

const address = { name: "A", phone: "9", street: "S", city: "C", state: "TN", pincode: "600001" };

async function placeOrderFor(session) {
  const product = await Product.create({ name: "Mug", category: "Home", price: 300, image: "mug" });
  await request(app).post("/api/cart").set(auth(session.token))
    .send({ userId: String(session.user._id), productId: String(product._id) });
  const res = await request(app).post("/api/orders").set(auth(session.token))
    .send({ shippingAddress: address, paymentMethod: "COD" });
  return res.body.data;
}

describe("orders", () => {
  test("placing an order requires sign-in", async () => {
    const res = await request(app).post("/api/orders").send({ shippingAddress: address, paymentMethod: "COD" });
    expect(res.status).toBe(401);
  });

  test("order is created for the token's user, not body.userId", async () => {
    const me = await createUser();
    const victim = await createUser();
    const product = await Product.create({ name: "Mug", category: "Home", price: 300, image: "mug" });
    await request(app).post("/api/cart").set(auth(me.token)).send({ userId: String(me.user._id), productId: String(product._id) });
    const res = await request(app).post("/api/orders").set(auth(me.token))
      .send({ userId: String(victim.user._id), shippingAddress: address, paymentMethod: "COD" });
    expect(res.status).toBe(201);
    expect(String(res.body.data.user)).toBe(String(me.user._id));
  });

  test("user cannot list another user's orders", async () => {
    const me = await createUser();
    const victim = await createUser();
    expect((await request(app).get(`/api/orders/user/${victim.user._id}`).set(auth(me.token))).status).toBe(403);
  });

  test("user cannot read or cancel another user's order", async () => {
    const victim = await createUser();
    const order = await placeOrderFor(victim);
    const me = await createUser();
    expect((await request(app).get(`/api/orders/${order._id}`).set(auth(me.token))).status).toBe(404);
    expect((await request(app).patch(`/api/orders/${order._id}/cancel`).set(auth(me.token))).status).toBe(404);
    expect((await Order.findById(order._id)).status).toBe("Pending");
  });

  test("owner and admin can read the order", async () => {
    const owner = await createUser();
    const order = await placeOrderFor(owner);
    const admin = await createAdmin();
    expect((await request(app).get(`/api/orders/${order._id}`).set(auth(owner.token))).status).toBe(200);
    expect((await request(app).get(`/api/orders/${order._id}`).set(auth(admin.token))).status).toBe(200);
  });
});

describe("payments", () => {
  test("user cannot create a payment for another user's order", async () => {
    const victim = await createUser();
    const order = await placeOrderFor(victim);
    const me = await createUser();
    const res = await request(app).post("/api/payments").set(auth(me.token)).send({ orderId: order._id, paymentMethod: "UPI" });
    expect(res.status).toBe(404);
  });

  test("user cannot list another user's payments", async () => {
    const me = await createUser();
    const victim = await createUser();
    expect((await request(app).get(`/api/payments/user/${victim.user._id}`).set(auth(me.token))).status).toBe(403);
  });
});

describe("contact", () => {
  test("anonymous message is stored without a user", async () => {
    const res = await request(app).post("/api/contact")
      .send({ name: "A", email: "a@test.com", subject: "Hi", message: "Hello", userId: "64b000000000000000000000" });
    expect(res.status).toBe(201);
    expect((await Contact.findById(res.body.data._id)).user).toBeNull();
  });

  test("listing messages returns only the caller's own", async () => {
    const me = await createUser();
    const other = await createUser();
    await request(app).post("/api/contact").set(auth(other.token)).send({ name: "O", email: "o@test.com", subject: "S", message: "M" });
    await request(app).post("/api/contact").set(auth(me.token)).send({ name: "M", email: "m@test.com", subject: "S", message: "M" });
    const res = await request(app).get(`/api/contact?userId=${other.user._id}`).set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].email).toBe("m@test.com");
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/orderPaymentOwnership.test.js`
Expected: FAIL — order placement without token returns 400 and cross-user reads return 200.

- [ ] **Step 3: Update `backend/routes/orderRoutes.js`**

Add imports:

```js
const { authenticate } = require("../middleware/auth");
const { canAccess, requireSelfOrAdmin } = require("../middleware/owner");

/* Owner-or-admin lookup; foreign orders look like missing ones (no id probing) */
async function findAccessibleOrder(req, query) {
  const order = await query;
  if (!order || !canAccess(req.user, order.user?._id ?? order.user)) return null;
  return order;
}
```

`POST /` — register as `router.post("/", authenticate, async (req, res) => {` and replace its first lines with:

```js
    const { shippingAddress, paymentMethod } = req.body;
    const userId = String(req.user._id);
    if (!shippingAddress || !paymentMethod) {
      return res.status(400).json({ success: false, message: "shippingAddress and paymentMethod are required" });
    }
```

(Delete the old `/^[0-9a-f]{24}$/` `SIGN_IN_REQUIRED` block — `authenticate` now covers it; the code string is not used by the frontend.)

`GET /user/:userId` → `router.get("/user/:userId", authenticate, requireSelfOrAdmin("userId"), async …` (body unchanged).

`GET /:id` → `router.get("/:id", authenticate, async …` and replace the lookup with:

```js
    const order = await findAccessibleOrder(req, Order.findById(req.params.id).populate("user", "name email phone"));
```

`cancelOrder` → register as `router.put("/:id/cancel", authenticate, cancelOrder)` and `router.patch("/:id/cancel", authenticate, cancelOrder)`, and replace its lookup with:

```js
    const order = await findAccessibleOrder(req, Order.findById(req.params.id));
```

- [ ] **Step 4: Update `backend/routes/paymentRoutes.js`**

Add imports:

```js
const { authenticate } = require("../middleware/auth");
const { canAccess, requireSelfOrAdmin } = require("../middleware/owner");
```

- `router.get("/user/:userId", authenticate, requireSelfOrAdmin("userId"), async …` (body unchanged).
- `router.post("/", authenticate, async …` and change the order lookup to:

```js
    const order = await Order.findById(orderId);
    if (!order || !canAccess(req.user, order.user)) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
```

- `router.get("/:id", authenticate, async …` and after loading the payment:

```js
    if (!payment || !canAccess(req.user, payment.user?._id ?? payment.user)) {
      return res.status(404).json({ success: false, message: "Payment not found" });
    }
```

- [ ] **Step 5: Update `backend/routes/contactRoutes.js`**

Add `const { authenticate, optionalAuth } = require("../middleware/auth");`

`POST /` → `router.post("/", optionalAuth, async …`; destructure without `userId` and create with:

```js
    const contact = await Contact.create({ name, email, subject, message, user: req.user?._id ?? null });
```

`GET /` → replace the whole handler with:

```js
/* GET /api/contact — the signed-in user's own messages */
router.get("/", authenticate, async (req, res) => {
  try {
    const contacts = await Contact.find({ user: req.user._id }).sort({ createdAt: -1 });
    res.json({ success: true, message: "Messages loaded", data: contacts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});
```

- [ ] **Step 6: Run tests**

Run: `npm test` → Expected: all pass.

- [ ] **Step 7: Commit**

```bash
git add routes/orderRoutes.js routes/paymentRoutes.js routes/contactRoutes.js tests/orderPaymentOwnership.test.js
git commit -m "fix(api): enforce ownership on orders, payments and contact messages"
```

---

### Task 8: Validate URL fields and escape search regex

**Files:**
- Create: `backend/utils/url.js`, `backend/utils/regex.js`, `backend/tests/inputSafety.test.js`
- Modify: `backend/models/Product.js:14`, `backend/models/Banner.js:8-10`, `backend/models/Category.js:8`, `backend/routes/customerRoutes.js:13-17`

- [ ] **Step 1: Write the failing test `backend/tests/inputSafety.test.js`**

```js
const request = require("supertest");
const app = require("../app");
const { isSafeUrl } = require("../utils/url");
const { createAdmin, createUser, auth } = require("./helpers");

describe("isSafeUrl", () => {
  test.each([
    "https://images.unsplash.com/photo-1?w=600&q=85",
    "http://example.com/a.png",
    "watch1",
    "categories.html?cat=Home",
    "images/team/a.png",
    "",
  ])("accepts %p", (url) => expect(isSafeUrl(url)).toBe(true));

  test.each([
    "javascript:alert(1)",
    "JaVaScRiPt:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "//evil.example.com/x.png",
    'x" onerror="alert(1)',
    "https://ok.com/a.png\" onerror=\"alert(1)",
  ])("rejects %p", (url) => expect(isSafeUrl(url)).toBe(false));
});

describe("models reject unsafe URLs", () => {
  test("banner with javascript: buttonUrl is rejected with 400", async () => {
    const { token } = await createAdmin();
    const res = await request(app).post("/api/banners").set(auth(token))
      .send({ title: "T", image: "https://ok.com/a.png", buttonUrl: "javascript:alert(1)" });
    expect(res.status).toBe(400);
  });

  test("product update with attribute-breaking image is rejected with 400", async () => {
    const { token } = await createAdmin();
    const created = await request(app).post("/api/products").set(auth(token))
      .send({ name: "Lamp", category: "Home", price: 1, image: "lamp" });
    const res = await request(app).patch(`/api/products/${created.body.data._id}`).set(auth(token))
      .send({ image: 'x" onerror="alert(1)' });
    expect(res.status).toBe(400);
  });
});

describe("customer search", () => {
  test("treats regex metacharacters literally", async () => {
    const { token } = await createAdmin();
    await createUser({ name: "abc" });
    const bad = await request(app).get("/api/customers?search=(").set(auth(token));
    expect(bad.status).toBe(200);
    const dot = await request(app).get("/api/customers?search=a.c").set(auth(token));
    expect(dot.body.data.map((u) => u.name)).not.toContain("abc");
  });
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/inputSafety.test.js`
Expected: FAIL — `Cannot find module '../utils/url'`.

- [ ] **Step 3: Create `backend/utils/url.js`**

```js
const SCHEME   = /^[a-z][a-z0-9+.-]*:/i;
const HTTP_URL = /^https?:\/\/[^\s"'<>`]+$/i;
const RELATIVE = /^[\w\-./?=&%#]+$/;

/* Accepts http(s) URLs, same-site relative paths and image keys (e.g. "watch1").
   Rejects other schemes (javascript:, data:), protocol-relative URLs and
   anything containing quotes, spaces or angle brackets. */
function isSafeUrl(value) {
  if (value === undefined || value === null || value === "") return true;
  const s = String(value).trim();
  if (HTTP_URL.test(s)) return true;
  return !SCHEME.test(s) && !s.startsWith("//") && RELATIVE.test(s);
}

const urlValidator = {
  validator: isSafeUrl,
  message: (props) => `${props.path} must be an http(s) URL or a relative path`,
};

module.exports = { isSafeUrl, urlValidator };
```

- [ ] **Step 4: Create `backend/utils/regex.js`**

```js
/* Escape user input before embedding it in a RegExp / $regex */
function escapeRegex(input) {
  return String(input).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

module.exports = { escapeRegex };
```

- [ ] **Step 5: Attach validators to models**

`backend/models/Product.js` — add `const { urlValidator } = require("../utils/url");` and change the image line to:

```js
    image:       { type: String, required: true, validate: urlValidator },
```

`backend/models/Banner.js` — same import; change:

```js
    image:        { type: String, required: true, validate: urlValidator },
    // …
    buttonUrl:    { type: String, default: "shop.html", validate: urlValidator },
```

`backend/models/Category.js` — same import; change:

```js
    image:       { type: String, default: "", validate: urlValidator },
```

- [ ] **Step 6: Escape the search in `backend/routes/customerRoutes.js`**

Add `const { escapeRegex } = require("../utils/regex");` and replace the `$or` block with:

```js
    if (search) {
      const pattern = escapeRegex(search);
      filter.$or = [
        { name:  { $regex: pattern, $options: "i" } },
        { email: { $regex: pattern, $options: "i" } },
      ];
    }
```

- [ ] **Step 7: Run tests and re-seed check**

Run: `npm test` → Expected: all pass.
Run: `node -e "const {isSafeUrl}=require('./utils/url');const s=require('fs').readFileSync('seed.js','utf8');const bad=[...s.matchAll(/(?:image|buttonUrl):\s*\"([^\"]*)\"/g)].map(m=>m[1]).filter(u=>!isSafeUrl(u));console.log(bad.length?bad:'seed ok')"`
Expected: `seed ok` (all existing seed data still validates).

- [ ] **Step 8: Commit**

```bash
git add utils/url.js utils/regex.js models routes/customerRoutes.js tests/inputSafety.test.js
git commit -m "fix(api): validate URL fields and escape customer search input"
```

---

### Task 9: Rate-limit login and registration

**Files:**
- Create: `backend/middleware/rateLimit.js`, `backend/tests/rateLimit.test.js`
- Modify: `backend/routes/authRoutes.js` (`/register`, `/login` registrations)

- [ ] **Step 1: Write the failing test `backend/tests/rateLimit.test.js`**

(Separate file: Jest gives each file a fresh module registry, so the limiter's counter starts at zero.)

```js
const request = require("supertest");
const app = require("../app");

test("login is limited to 20 attempts per window", async () => {
  const body = { email: "nobody@test.com", password: "wrong-pass" };
  for (let i = 0; i < 20; i += 1) {
    expect((await request(app).post("/api/auth/login").send(body)).status).toBe(401);
  }
  const blocked = await request(app).post("/api/auth/login").send(body);
  expect(blocked.status).toBe(429);
  expect(blocked.body.success).toBe(false);
});
```

- [ ] **Step 2: Run it to verify it fails**

Run: `npm test -- tests/rateLimit.test.js`
Expected: FAIL — 21st request returns 401, not 429.

- [ ] **Step 3: Create `backend/middleware/rateLimit.js`**

```js
const { rateLimit } = require("express-rate-limit");

/* Brute-force protection for credential endpoints (per IP) */
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 20,
  standardHeaders: "draft-7",
  legacyHeaders: false,
  message: { success: false, message: "Too many attempts. Please try again in 15 minutes." },
});

module.exports = { authLimiter };
```

- [ ] **Step 4: Apply in `backend/routes/authRoutes.js`**

Add `const { authLimiter } = require("../middleware/rateLimit");` and change:

```js
router.post("/register", authLimiter, async (req, res) => {
// …
router.post("/login", authLimiter, async (req, res) => {
```

- [ ] **Step 5: Run tests**

Run: `npm test` → Expected: all pass (auth.test.js makes < 20 calls per file).

- [ ] **Step 6: Commit**

```bash
git add middleware/rateLimit.js routes/authRoutes.js tests/rateLimit.test.js
git commit -m "feat(auth): rate-limit login and registration"
```

---

### Task 10: Frontend sends the token

**Files:**
- Modify: `frontend/shared.js:11-49`, `frontend/admin-dashboard.html:250-260`, `frontend/account.js:531,568`

- [ ] **Step 1: Replace the API config + auth block in `frontend/shared.js` (lines 11-49)**

```js
const API_BASE  = "http://localhost:5000/api";
const USE_API   = true;
const TOKEN_KEY = "blueshell_token";

function authToken() {
  return localStorage.getItem(TOKEN_KEY);
}
function saveSession(res) {
  if (res?.user && res?.token) {
    saveJSON("blueshell_user", res.user);
    localStorage.setItem(TOKEN_KEY, res.token);
  }
}
function clearSession() {
  localStorage.removeItem("blueshell_user");
  localStorage.removeItem(TOKEN_KEY);
}

/* Fetch wrapper — attaches the session token when signed in.
   Unwraps the backend's { success, message, data } envelope automatically. */
async function apiFetch(path, options = {}) {
  try {
    const token   = authToken();
    const headers = { "Content-Type": "application/json" };
    if (token) headers.Authorization = `Bearer ${token}`;
    const res  = await fetch(`${API_BASE}${path}`, { ...options, headers: { ...headers, ...options.headers } });
    const body = await res.json();
    /* Expired or revoked session: drop it so the UI falls back to guest */
    if (res.status === 401 && token) clearSession();
    if (!res.ok) throw new Error(body.message || "API error");
    return body && typeof body === "object" && "data" in body ? body.data : body;
  } catch (err) {
    console.warn(`API call failed (${path}):`, err.message);
    return null;
  }
}

/* ─── Auth helpers — server issues a JWT on login/register ── */
async function apiRegister(name, email, password, phone) {
  const res = await apiFetch("/auth/register", { method: "POST", body: JSON.stringify({ name, email, password, phone }) });
  saveSession(res);
  return res;
}
async function apiLogin(email, password) {
  const res = await apiFetch("/auth/login", { method: "POST", body: JSON.stringify({ email, password }) });
  saveSession(res);
  return res;
}
function currentUser() {
  return authToken() ? loadJSON("blueshell_user", null) : null;
}
function isLoggedIn() {
  return !!currentUser();
}
function apiLogout() {
  apiFetch("/auth/logout", { method: "POST" });
  clearSession();
}
```

(`currentUser()` now requires a token, so users who signed in before this change are treated as guests and must sign in again; that is intended.)

- [ ] **Step 2: Update profile helpers in `frontend/shared.js`**

The server ignores `userId` now; stop sending it:

```js
async function apiGetProfile() {
  return isLoggedIn() ? await apiFetch("/auth/profile") : null;
}
async function apiUpdateProfile(data) {
  return await apiFetch("/auth/profile", { method: "PUT", body: JSON.stringify(data) });
}
```

and in `apiSendContact` drop `userId: currentUser()?._id` from the body, and in `apiCreateOrder` drop `userId: currentUser()?._id`.

- [ ] **Step 3: Update comments in `frontend/account.js`**

Line 531: replace `/* No token — the validated user object is stored locally only */` with `/* Session token + user saved by apiLogin() */`.
Line 568: replace `/* User object stored locally — no token involved */` with `/* Session token + user saved by apiRegister() */`.

- [ ] **Step 4: Update the admin gate in `frontend/admin-dashboard.html` (lines 250-260)**

```js
/* =============================================================
   admin-dashboard.js — BlueShell Super Admin panel
   This redirect is UX only. Every admin API route is enforced
   server-side (authenticate + requireAdmin).
============================================================= */
const user = currentUser();

/* ── Gate: must be signed in as admin ── */
if (!user || user.role !== "admin") {
  window.location.href = "account.html";
}
```

- [ ] **Step 5: Manual verification (use the webapp-testing skill / Playwright)**

```bash
cd backend && npm run seed && npm run dev
```

Open `http://localhost:5000/account.html` and check:
1. Sign in as the seed admin → redirected to admin dashboard; Products, Orders, Customers, Settings tabs load data.
2. In DevTools → Network, admin requests carry `Authorization: Bearer …`.
3. Sign out, then call `fetch("/api/admin/stats").then(r => r.status)` in the console → `401`.
4. As a guest: add to cart, toggle wishlist on `shop.html` → both work.
5. Sign in as `demo@blueshell.com` → cart, wishlist, profile load; place a COD order → success toast and order visible under Orders.
6. In localStorage, edit `blueshell_token` to `x` and reload → UI falls back to guest, no console errors other than the 401 warning.

- [ ] **Step 6: Commit**

```bash
git add frontend/shared.js frontend/account.js frontend/admin-dashboard.html
git commit -m "feat(frontend): send JWT on API calls and stop sending user ids"
```

---

### Task 11: Escape all dynamic HTML in the frontend

**Files:**
- Modify: `frontend/shared.js`, `frontend/home.js`, `frontend/deals.js`, `frontend/categories.js`, `frontend/best-sellers.js`, `frontend/account.js`, `frontend/admin-dashboard.html`

**The rule** — inside any template literal that becomes HTML (`innerHTML`, `insertAdjacentHTML`, or a string returned to one), every `${…}` must be exactly one of:
- `esc(value)` — any text or attribute value that came from the API, localStorage or user input;
- `safeUrl(value)` — any value placed in `src=` or `href=`;
- a number produced by `formatINR(…)`, `Number(…)`, `.toFixed(…)`, `.length`, or arithmetic;
- a constant defined in the same file (icons, class names, `NAV` entries) or the result of a render function that itself follows this rule.

- [ ] **Step 1: Add `safeUrl` to `frontend/shared.js` directly below `esc` (line ~687)**

```js
/* For src/href attributes: allow http(s) URLs and same-site relative paths only.
   Returns an attribute-safe (escaped) string. */
function safeUrl(url, fallback = "#") {
  const s = String(url ?? "").trim();
  const ok = /^https?:\/\//i.test(s) || (s && !/^[a-z][a-z0-9+.-]*:/i.test(s) && !s.startsWith("//"));
  return esc(ok ? s : fallback);
}
```

Also tighten `productImage` (line 233): change `if (key && key.startsWith("http")) return key;` to `if (key && /^https?:\/\//i.test(key)) return key;`.

- [ ] **Step 2: `frontend/shared.js` renderers (lines 398-434, 615-625, 669-672)**

Apply the rule. The exact replacements:

```js
// 398
      <img src="${safeUrl(productImage(p.image))}" alt="${esc(p.name)}" class="w-full h-full object-cover transition duration-500 group-hover:scale-105" />
// 400
      ${p.badge ? `<span class="absolute top-3 left-3 bg-amber-500 text-white text-[11px] font-semibold px-2 py-1 rounded-full">${esc(p.badge)}</span>` : ""}
// 409-410
      <p class="text-[11px] uppercase tracking-wide text-blue-600 font-semibold">${esc(p.category)}</p>
      <h3 class="text-sm font-semibold text-slate-900 leading-snug">${esc(p.name)}</h3>
// 429
      <img src="${safeUrl(productImage(p.image))}" class="w-full h-full object-cover" alt="${esc(p.name)}"/>
// 433-434
      <p class="text-[11px] uppercase tracking-wide text-blue-600 font-semibold">${esc(p.category)}</p>
      <h3 class="text-sm font-semibold text-slate-900">${esc(p.name)}</h3>
// 615
        <img src="${safeUrl(productImage(p.image, 700, 700))}" class="w-full h-full object-cover" alt="${esc(p.name)}"/>
// 618-619
        <p class="text-xs uppercase tracking-wide text-blue-600 font-semibold">${esc(p.category)}</p>
        <h2 class="text-2xl font-bold text-slate-900">${esc(p.name)}</h2>
// 625: ${p.name} → ${esc(p.name)}
// 669
        <img src="${safeUrl(productImage(p.image))}" class="w-9 h-9 rounded-md object-cover" alt=""/>
// 671-672
          <p class="text-sm font-medium text-slate-900">${esc(p.name)}</p>
          <p class="text-xs text-slate-400">${esc(p.category)} · ${formatINR(p.price)}</p>
```

Any `data-*="${p.id}"` attributes in these renderers: wrap as `${esc(p.id)}`.

- [ ] **Step 3: `frontend/home.js` (lines 44-45, 80-84)**

```js
    <a href="${safeUrl(b.buttonUrl || "shop.html", "shop.html")}" class="banner-slide absolute inset-0 block transition-opacity duration-700 ${i === 0 ? "opacity-100" : "opacity-0"}">
      <img src="${safeUrl(b.image)}" alt="${esc(b.title)}" class="absolute inset-0 w-full h-full object-cover"/>
// 80
        <img src="${safeUrl(productImage(c.name))}" class="w-full h-full object-cover transition duration-300 group-hover:scale-105 group-hover:-translate-y-1" alt="${esc(c.name)}"/>
// 84
          <p class="font-semibold text-sm text-slate-900">${esc(c.name)}</p>
```

Any `href="...${encodeURIComponent(c.name)}"` is already safe; leave it. Any other `${c.*}` / `${b.*}` string in the file: apply the rule.

- [ ] **Step 4: `frontend/deals.js` (lines 54-60), `frontend/categories.js` (29-33), `frontend/best-sellers.js` (53-57)**

Same replacements as Step 2: `src="${safeUrl(productImage(...))}"`, `alt="${esc(x.name)}"`, `${esc(p.badge)}`, `${esc(p.category)}`, `${esc(x.name)}`. `categories.js:74` (`banner.src = productImage(activeCat)`) is a DOM property, not HTML — leave it.

- [ ] **Step 5: `frontend/account.js`**

List the candidates:

```bash
grep -nE '\$\{[^}]*\b(order|o|p|item|i|it|data|pay|u|c)\.[A-Za-z_.?]+' frontend/account.js | grep -vE 'esc\(|safeUrl\(|formatINR\(|\.length|Number\('
```

Fix every printed line that is a string field per the rule — including `order.customer.name`, `order.customer.address`, `order.customer.city`, `p.name`, `order.orderId`, `order.paymentMethod`, `order.orderStatus`, `order.paymentStatus`, and any `productImage(...)` in `src=`. Re-run the grep: every remaining line must be a number or constant; list any line you deliberately left unescaped, with the reason, in the PR description.

- [ ] **Step 6: `frontend/admin-dashboard.html`**

List the candidates:

```bash
grep -nE '\$\{[^}]*\b(p|o|c|b|i|it|u|w|x|pay|cart|item|order|s|data|m)\.[A-Za-z_.?]+' frontend/admin-dashboard.html | grep -vE 'esc\(|safeUrl\(|formatINR\(|\.length|Number\(|\.toFixed\(|n\.icon|n\.id|n\.label'
```

Fix every printed string field per the rule, including the four `productImage(...)` uses in `src=` (order details modal, carts, wishlists, products tables), customer `name`/`email`/`phone`, order `shippingAddress.*`, banner `title`/`image`/`buttonUrl`, category `name`/`description`/`image`, payment `transactionId`/`paymentDetails.*`, and every `value="${…}"` inside `fieldInput(...)` (escape inside `fieldInput` itself once: `value="${esc(value)}"`). Re-run the grep until only numbers/constants remain.

- [ ] **Step 7: XSS smoke test (webapp-testing skill / Playwright)**

With the server running and signed in as admin, in the browser console:

```js
const H = { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("blueshell_token")}` };
await fetch("/api/products", { method: "POST", headers: H, body: JSON.stringify({
  name: '<img src=x onerror="window.__xss=1">', category: '<b id="xss-cat">C</b>', badge: '<svg onload="window.__xss=1">',
  price: 1, image: "watch1" }) }).then(r => r.status); // 201
await fetch("/api/categories", { method: "POST", headers: H, body: JSON.stringify({ name: '<img src=x onerror="window.__xss=1">' }) }).then(r => r.status); // 201
await fetch("/api/banners", { method: "POST", headers: H, body: JSON.stringify({ title: "T", image: "javascript:alert(1)" }) }).then(r => r.status); // 400
```

Then visit `index.html`, `shop.html`, `deals.html`, `categories.html`, `account.html`, `admin-dashboard.html` (every tab). On each page run `window.__xss` → expected `undefined`, and `document.getElementById("xss-cat")` → expected `null`; the payloads must render as visible text. Delete the test product and category from the admin dashboard afterwards.

- [ ] **Step 8: Commit**

```bash
git add frontend
git commit -m "fix(frontend): escape all dynamic HTML and restrict URL attributes"
```

---

### Task 12: Docs, Postman and ADR

**Files:**
- Create: `docs/adr/0001-auth-bearer-jwt.md`
- Modify: `README.md`, `backend/BlueShell.postman_collection.json`

- [ ] **Step 1: Create `docs/adr/0001-auth-bearer-jwt.md`**

```markdown
# ADR-0001: Bearer JWT for API authentication

- Status: Accepted
- Date: 2026-12-02

## Context
The API had no authentication; the admin UI trusted a role stored in localStorage and
all per-user endpoints trusted a client-supplied userId. The frontend calls an absolute
API_BASE and may be served from a different origin than the API during development.

## Decision
- Login/register return a signed HS256 JWT (`sub` = user id, default expiry 7 days, `JWT_SECRET` from env).
- The frontend stores it in localStorage and sends `Authorization: Bearer <token>` from `apiFetch`.
- The server loads the user from the DB on every authenticated request; role checks use the DB role.
- Per-user resources derive the owner from the token; guests may only use `guest_*` ids.

## Alternatives considered
- httpOnly session cookie: immune to token theft via XSS, but needs CORS credentials,
  CSRF protection and a single origin. Revisit once the frontend is always served by the API.

## Consequences
- An XSS bug could read the token, so output escaping (`esc`/`safeUrl`) is mandatory for all dynamic HTML.
- Tokens cannot be revoked before expiry except by deleting/demoting the user or rotating `JWT_SECRET`.
```

- [ ] **Step 2: Replace `README.md`**

````markdown
# BlueShell

E-commerce storefront and admin dashboard: Express + MongoDB API (`backend/`) serving a static HTML/JS frontend (`frontend/`).

## Run locally

```bash
cd backend
npm install
cp .env.example .env   # set MONGO_URI, JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD
npm run seed           # resets the database and creates the admin user
npm run dev            # http://localhost:5000
```

## Test

```bash
cd backend
npm test               # Jest + Supertest against an in-memory MongoDB
```

## Security model

- Login returns a JWT; the frontend sends it as `Authorization: Bearer <token>`.
- Admin endpoints require an admin account (`authenticate` + `requireAdmin`).
- Per-user data (profile, cart, wishlist, orders, payments, messages) is scoped to the signed-in user; guests can use carts/wishlists via a `guest_*` id.
- All dynamic HTML goes through `esc()` / `safeUrl()` in `frontend/shared.js`.

See `docs/adr/` for design decisions.
````

- [ ] **Step 3: Update `backend/BlueShell.postman_collection.json`**

Add a `token` variable to the `variable` array:

```json
    { "key": "token", "value": "" }
```

Add a collection-level auth block next to `"variable"`:

```json
  "auth": { "type": "bearer", "bearer": [{ "key": "token", "value": "{{token}}", "type": "string" }] },
```

Add to the "Login" request object a test script that stores the token:

```json
        "event": [{ "listen": "test", "script": { "type": "text/javascript", "exec": [
          "const t = pm.response.json().token; if (t) pm.collectionVariables.set('token', t);"
        ] } }],
```

Rename the request `"Login (no token returned)"` to `"Login"`. Validate: `python3 -c "import json;json.load(open('backend/BlueShell.postman_collection.json'))"`.

- [ ] **Step 4: Commit**

```bash
git add docs/adr README.md backend/BlueShell.postman_collection.json
git commit -m "docs: document auth model, local setup and Postman token flow"
```

---

### Task 13: Final verification and PR

- [ ] **Step 1: Full test run**

Run: `cd backend && npm test`
Expected: all suites pass, 0 failures. Paste the summary into the PR.

- [ ] **Step 2: Secret scan of the branch**

Run: `git grep -nE "mongodb\+srv|(JWT_SECRET|ADMIN_PASSWORD)=[^c]" $(git rev-list origin/dev..HEAD)`
Expected: no output. Also grep for the real admin password from your local `backend/.env` (type it in the shell; never write it into a tracked file).

- [ ] **Step 3: Re-run the Task 10 Step 5 and Task 11 Step 7 manual checks end to end.**

- [ ] **Step 4: Push and open PR into `dev`**

```bash
git push -u origin fix/security-hardening
gh pr create --base dev --title "fix: server-side auth, ownership checks and XSS hardening" --body-file pr-body.md
```

Write `pr-body.md` (outside the repo, not committed) with: the findings table from this plan, the commit list (`git log --oneline origin/dev..HEAD`), the `npm test` summary, the manual check results, any intentionally unescaped lines from Task 11, and the note that existing sessions must sign in again.

---

## Out of scope — follow-up plans

Found while reading the code; intentionally **not** changed here to keep this PR reviewable:

**Plan 2 — Layered architecture & data/algorithm fixes**
- Move to `src/` with routes → controllers → services → repositories/models; central `asyncHandler` + error middleware (stop leaking `err.message` on 500s); request validation layer (e.g. zod) instead of ad-hoc checks.
- Duplicate payment records: `POST /api/orders` already creates a `Payment` (`orderRoutes.js:426`) and the frontend then calls `POST /api/payments` again (`account.js:324`).
- `GET /api/admin/stats` loads every order, cart and wishlist into memory (O(n) documents per request) — replace with `$group`/`$facet` aggregations.
- `GET /api/customers` runs one `Order.find` per customer (N+1) — replace with a single `$lookup`/`$group` aggregation.
- Coupon discount is computed once at apply time and goes stale when cart items change (`cartRoutes.js:155-177`); coupons are hardcoded in two places (`cartRoutes.js:7`, `shared.js:150`).
- Cart item `price` is a snapshot from add-time; order totals don't re-read current product prices or check stock.
- Delivery fee/threshold hardcoded in `orderRoutes.js:407` while also stored in Settings.
- Mass assignment: product/category/banner create/update pass `req.body` straight to Mongoose.
- `frontend/script.js` (1,122 lines) is loaded by no page — confirm and delete.

**Plan 3 — Tooling**
- ESLint + Prettier, `npm run lint`, pre-commit hook, GitHub Actions CI running lint + tests on PRs to `dev`.
- `helmet` with a CSP compatible with the Tailwind CDN, restricted CORS origin.
