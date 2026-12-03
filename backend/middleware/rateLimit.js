const { rateLimit, MemoryStore } = require("express-rate-limit");

/* ── Rate limiters (per client IP) ──
   Each limiter has its own in-memory store. Fine for a single instance; use a shared
   store (e.g. Redis) if the API is scaled horizontally. */
const stores = [];

function limiter({ windowMs, limit, message, ...rest }) {
  const store = new MemoryStore();
  stores.push(store);
  return rateLimit({
    windowMs,
    limit,
    store,
    standardHeaders: "draft-7",
    legacyHeaders:   false,
    message:         { success: false, message },
    /* Groups IPv6 clients by /56 so rotating addresses inside one allocation can't bypass the limit.
       Only for the default IP key: v8 raises ERR_ERL_IPV6SUBNET_OR_KEYGENERATOR if both are set. */
    ...(rest.keyGenerator ? {} : { ipv6Subnet: 56 }),
    ...rest,
  });
}

const FIFTEEN_MIN = 15 * 60 * 1000;
const ONE_HOUR    = 60 * 60 * 1000;

/* Failed logins only (2xx/3xx and server errors are not counted), so real users signing in
   repeatedly are never locked out and an outage cannot burn anyone's allowance */
const loginLimiter = limiter({
  windowMs:               FIFTEEN_MIN,
  limit:                  10,
  skipSuccessfulRequests: true,
  requestWasSuccessful:   (req, res) => res.statusCode < 400 || res.statusCode >= 500,
  message:                "Too many failed sign-in attempts. Please try again in 15 minutes.",
});

const registerLimiter = limiter({
  windowMs: ONE_HOUR,
  limit:    10,
  message:  "Too many accounts created from this network. Please try again later.",
});

/* Guards current-password guessing through PUT /profile. Keyed per IP, never per user: a per-user
   key would let a token thief block the owner from changing the password (the only way to revoke
   the stolen token). Counts only requests where the current password was wrong (the route sets
   res.locals.badCurrentPassword); edits without a password never touch the limiter. */
const profileLimiter = limiter({
  windowMs:               FIFTEEN_MIN,
  limit:                  10,
  skipSuccessfulRequests: true,
  skip:                   (req) => req.body?.password === undefined,
  requestWasSuccessful:   (req, res) => !res.locals.badCurrentPassword,
  message:                "Too many attempts. Please try again in 15 minutes.",
});

const contactLimiter = limiter({
  windowMs: ONE_HOUR,
  limit:    5,
  message:  "Too many messages. Please try again later.",
});

/* Test hook: clear every counter */
async function resetRateLimits() {
  await Promise.all(stores.map((s) => s.resetAll()));
}

module.exports = { loginLimiter, registerLimiter, profileLimiter, contactLimiter, resetRateLimits };
