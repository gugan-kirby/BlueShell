# Follow-ups

## Pre-deploy checklist

- [ ] Rotate the MongoDB Atlas password; it was exposed once.
- [ ] Confirm the production admin account does not use `admin@blueshell.com` with the demo password formerly shown on the sign-in page. Rotate it if it does.
- [ ] Set a strong `JWT_SECRET` (at least 32 random characters) and a `TRUST_PROXY` equal to the real number of proxy hops.
- [ ] Run these read-only data checks:
  - Product, Category and Banner `image` and `buttonUrl` values against `isSafeUrl` (note it rejects `&amp;` in pasted URLs).
  - Products with no `status` field (`{ status: { $exists: false } }`); backfill to `"Active"` if any exist.
  - Legacy carts with non-integer quantities or quantities over 99.
- [ ] Regenerate the Razorpay test keys (they were shared in chat), and use fresh live keys and webhook secret in production.
- [ ] Host the API over HTTPS and register the webhook at `/api/payments/razorpay/webhook` with `RAZORPAY_WEBHOOK_SECRET` set (see docs/payments.md).
- [ ] Tell users that everyone must sign in again: old sessions without a token are cleared.

## Known issues / next plan

Architecture and data
- Move to `src/` with routes, controllers, services and models; add a central `asyncHandler` and error middleware (other routes still leak `err.message` on 500s); add a request validation layer (e.g. zod).
- Mass assignment: product, category and banner create/update pass `req.body` straight to Mongoose.
- `GET /api/admin/stats` loads every order, cart and wishlist into memory; use `$group` / `$facet`.
- `GET /api/customers` runs one `Order.find` per customer (N+1); use a single aggregation.
- `frontend/script.js` is loaded by no page; confirm and delete.
- Wallet enum cleanup.
- Remove `Cart.discountAmount` (needs a migration) and clamp legacy cart quantities.

Cart, orders and payments
- Order price is taken from the cart, not the product; there is no stock check or decrement (disabled products are already blocked from cart, wishlist and checkout).
- Cart item `price` is a snapshot from add time, and the coupon discount goes stale when items change. Coupons are hardcoded in two places (`cartRoutes.js`, `shared.js`).
- Delivery fee and threshold are hardcoded in `orderRoutes.js` as well as stored in Settings.
- Cart routes do findOne, push, save, which is not atomic; concurrent adds can create duplicate lines.
- Duplicate payment records: `POST /api/orders` creates a `Payment` and the frontend then calls `POST /api/payments` again. Add a unique index for one payment per order.
- Legacy cancelled UPI orders still show payment Success; a Delivered COD order leaves the Payment Pending. (Online orders now refund late payments automatically.)
- Admin "Refunded" on a Razorpay payment only records the status; the refund itself is issued from the Razorpay dashboard.
- Admin cancel is not atomic.

Frontend and auth
- Guest cart is not merged into the user's cart on login.
- Checkout's Rs 40 COD fee and unrounded discount differ from the server's totals.
- Order status is shown as "CONFIRMED" while the server says Pending.
- Register accepts weak passwords (6 characters). Add a longer minimum and breach-list checks.
- No log-out-everywhere or forgot-password flow, and no password-change UI; see ADR-0001 for revocation limits.
- Distributed password guessing is not covered (CAPTCHA or progressive delay, owner notification).

## Plan 3: tooling

- ESLint and Prettier, `npm run lint`, a pre-commit hook.
- GitHub Actions CI running lint and tests on PRs to `dev`.
- `helmet` with a CSP compatible with the Tailwind CDN.
- Restrict CORS to known origins (currently `*`).
