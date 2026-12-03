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
| `RAZORPAY_KEY_ID` / `RAZORPAY_KEY_SECRET` | Razorpay API keys (`rzp_test_…` or `rzp_live_…`). Set both or neither; when empty, only Cash on Delivery is offered. |
| `RAZORPAY_WEBHOOK_SECRET` | Secret you set on the Razorpay webhook. Webhooks are rejected while it is empty. |

Payments flow, webhooks and test-mode setup: [docs/payments.md](docs/payments.md).

## Deploy (Render)

`render.yaml` defines one free Render web service that runs the API and serves the frontend from the same URL.

1. In MongoDB Atlas, under **Network Access**, allow `0.0.0.0/0`. Render's free tier has no fixed IP.
2. In Render, choose **New → Blueprint** and pick this repo. Enter the secret values when asked: `MONGO_URI`, `JWT_SECRET`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` and `RAZORPAY_WEBHOOK_SECRET`.
3. In the Razorpay dashboard, register the webhook at `https://<app>.onrender.com/api/payments/razorpay/webhook`. Use the same webhook secret and the events listed in [docs/payments.md](docs/payments.md).

The free service sleeps when idle, so the first request after a while takes 30–50 seconds. Never run `npm run seed` against the production database.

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
