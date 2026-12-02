const { JsonWebTokenError } = require("jsonwebtoken");
const User                  = require("../models/User");
const { verifyToken }       = require("../utils/token");

/* ── Token parsing ── */

/* Scheme is case-insensitive (RFC 7235); exactly one token, nothing after it */
const BEARER = /^Bearer +([A-Za-z0-9\-_.]+)\s*$/i;

function readBearer(req) {
  const match = BEARER.exec(req.headers.authorization || "");
  return match ? match[1] : null;
}

/* Only JWT errors mean "not authenticated"; config/DB errors must surface as 500s */
function decode(token) {
  try {
    return verifyToken(token);
  } catch (err) {
    if (err instanceof JsonWebTokenError) return null; /* includes TokenExpiredError, NotBeforeError */
    throw err;
  }
}

const OBJECT_ID = /^[0-9a-f]{24}$/i;

/* sub must be a plain ObjectId string: never pass token data into a query as-is.
   ver must match the user's current tokenVersion (bumped on password change). */
async function loadUser(token) {
  const payload = decode(token);
  if (typeof payload?.sub !== "string" || !OBJECT_ID.test(payload.sub)) return null;
  const user = await User.findById(payload.sub);
  if (!user || payload.ver !== user.tokenVersion) return null;
  return user;
}

/* ── Middleware ── */

/* Requires a valid token; sets req.user to the current User document */
async function authenticate(req, res, next) {
  let user;
  try {
    const token = readBearer(req);
    if (!token) return res.status(401).json({ success: false, message: "Authentication required" });
    user = await loadUser(token);
  } catch (err) {
    return next(err);
  }
  if (!user) return res.status(401).json({ success: false, message: "Invalid or expired session" });
  req.user = user;
  next();
}

/* Sets req.user when a valid token is present; a missing or invalid token continues as a guest.
   Deliberate: guest access is safe because ownerFrom() only lets anonymous callers use guest_* ids. */
async function optionalAuth(req, res, next) {
  try {
    const token = readBearer(req);
    if (token) req.user = (await loadUser(token)) || undefined;
  } catch (err) {
    return next(err);
  }
  next();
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
