# ADR-0001: Bearer JWT for API authentication

- Status: Accepted
- Date: 2026-12-02

## Context

The API had no authentication. The admin UI trusted a role stored in localStorage, and all per-user endpoints trusted a client-supplied `userId`. The frontend calls an absolute `API_BASE` and may be served from a different origin than the API during development.

## Decision

### Token
- Login and register return a signed JWT with payload `{ sub, ver }`: the user id and the user's `tokenVersion`.
- HS256 only (pinned when signing and verifying). `JWT_SECRET` must be at least 32 random characters; the server refuses to start otherwise. Default lifetime is 7 days (`JWT_EXPIRES_IN`).
- The frontend stores the token in localStorage and sends `Authorization: Bearer <token>` from `apiFetch`.
- The user is reloaded from the database on every authenticated request. The role is read from the database, and a token is rejected if `ver !== user.tokenVersion` or the user no longer exists.

### Revocation
- A password change (the `User` pre-save hook) bumps `tokenVersion`, which revokes every existing token for that user. The profile route returns a fresh token for the current session.
- Otherwise a token can be revoked only by deleting or demoting the user, or by rotating `JWT_SECRET` (which logs everyone out).
- Logout is client-side only: `POST /auth/logout` does nothing on the server. A stolen token stays valid until it expires or the password changes. The frontend has no password-change UI yet.

### Storage and XSS
- Because the token lives in localStorage, any XSS means token theft. All dynamic HTML is escaped with `esc()`, and URLs go through `safeUrl()` in `frontend/shared.js`, which uses the browser's URL parser and allows only http(s) and relative URLs.
- The backend also validates URL fields on products, categories and banners (`backend/utils/url.js`).

### Ownership
- Guests may only use `guest_*` ids (cart, wishlist, contact form).
- A signed-in caller always acts as their own id. Claiming a different id returns 403.
- Orders, payments and contact messages derive the owner from the token. Foreign records return 404.
- Admin routes require a database role of `admin`.

### Rate limiting
All limits are per client IP. IPv6 addresses are grouped by /56 so rotating addresses inside one allocation does not bypass a limit.

| Limiter | Limit | Window | Counts |
|---|---|---|---|
| Login | 10 | 15 min | failed attempts only (4xx) |
| Register | 10 | 1 hour | all requests |
| Profile (password change) | 10 | 15 min | wrong current password only |
| Contact | 5 | 1 hour | all requests |

- Counters live in process memory: this supports a single instance only, and counters reset on restart. Scaling out needs a shared store.
- `TRUST_PROXY` must equal the real number of reverse-proxy hops (0 for none). Too low and every client shares the proxy's IP; too high and clients can spoof `X-Forwarded-For`.
- A per-account login limiter was deliberately not adopted: anyone could lock a victim out by guessing their email (lockout DoS).
- The profile limiter is per IP, not per user. A per-user key would let a token thief block the real owner from changing the password, which is the only way to revoke the stolen token.
- The register route's "Email already registered" response is an enumeration oracle; the limiter only caps it.

## Alternatives considered

- httpOnly session cookie: immune to token theft via XSS, but needs CORS credentials, CSRF protection and a single origin. Revisit once the frontend is always served by the API.

## Consequences

- An XSS bug could read the token, so output escaping (`esc` / `safeUrl`) is mandatory for all dynamic HTML.
- Every authenticated request costs one user lookup; in exchange, demotions, deletions and password changes take effect immediately.
- Existing sessions without a token had to be cleared, so all users sign in again after deploy.

## Future work

- Log out everywhere (bump `tokenVersion` on demand), plus a forgot-password flow.
- A shorter token lifetime, or short-lived access tokens with refresh tokens.
- A CAPTCHA or progressive delay against distributed password guessing; optionally revoke tokens after N wrong current passwords.
- A longer minimum password (currently 6) and breach-list checks.
- Raise the register limit (20-30/h) if signups grow.
