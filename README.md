# BlueShell

E-commerce storefront and admin dashboard: Express + MongoDB API (`backend/`) serving a static HTML/JS frontend (`frontend/`).

## Run locally

```bash
cd backend
npm install
cp .env.example .env   # then edit the values (see below)
npm run seed           # WARNING: see below
npm run dev            # http://localhost:5000
```

> **WARNING: `npm run seed` DROPS ALL COLLECTIONS** in the database named by `MONGO_URI`, then recreates sample data and the admin user. Never run it against a shared or production database.

## Environment variables

Set in `backend/.env` (never commit it). See `backend/.env.example`.

| Variable | Description |
|---|---|
| `PORT` | API port (default 5000). |
| `MONGO_URI` | MongoDB connection string. Required. |
| `JWT_SECRET` | Token signing secret: at least 32 random characters. Required. Generate with `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"`. |
| `JWT_EXPIRES_IN` | Token lifetime: seconds or a timespan like `7d` (default `7d`). |
| `TRUST_PROXY` | Number of reverse-proxy hops to trust for client IPs. `0` when not behind a proxy. Must match your hosting setup, since rate limiting keys on the client IP. |
| `ADMIN_EMAIL` | Email of the admin account created by `npm run seed`. |
| `ADMIN_PASSWORD` | Password of that admin account. Use a strong, unique value. |

## Deploy (Cloudflare)

`wrangler.jsonc` deploys only the static storefront in `frontend/` as a Cloudflare Worker (static assets). The Express API can't run on Workers. Host it separately (e.g. Render, Railway or a VPS) and set `PRODUCTION_API_BASE` in `frontend/shared.js` to its URL, such as `https://api.example.com/api`. Until then, the deployed pages load but API calls fail.

## Test

```bash
cd backend
npm test               # Jest + Supertest against an in-memory MongoDB
```

## API collection

Import `backend/BlueShell.postman_collection.json`. Set `adminEmail` and `adminPassword` in your own Postman environment, run **Login**, and the token is stored in the `token` variable and sent as a Bearer token automatically.

## Security model

- Login returns a JWT; the frontend sends it as `Authorization: Bearer <token>`. The user is reloaded on every request and tokens are revoked on password change.
- Admin endpoints require an admin account; per-user data is scoped to the signed-in user, and guests may only use `guest_*` ids for cart and wishlist.
- Auth endpoints are rate limited per IP (single-instance, in-memory).
- All dynamic HTML goes through `esc()` / `safeUrl()` in `frontend/shared.js`.
- Logout is client-side only, and the token lives in localStorage, so XSS means token theft.

Details and trade-offs: [ADR-0001](docs/adr/0001-auth-bearer-jwt.md). Pre-deploy checks and known issues: [docs/follow-ups.md](docs/follow-ups.md).
