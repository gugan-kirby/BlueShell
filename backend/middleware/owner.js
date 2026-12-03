const { isObjectId } = require("../utils/ids");

/* ── Cart/wishlist owner ── */

/* Guest ids are generated in the browser: "guest_" + base36 time + random */
const GUEST_ID = /^guest_[a-z0-9]{6,40}$/;

const OWNER_ERRORS = {
  400: "Invalid user id",
  401: "Please sign in to continue",
  403: "You can only access your own data",
};

/* Decide whose cart/wishlist a request may touch.
   - Signed in: always the token's user; a different claimed id is rejected (403).
   - Anonymous: only ids in the guest_* namespace, never a real user id (401). */
function resolveOwnerId(req, claimedId) {
  if (claimedId != null && typeof claimedId !== "string") return { error: 400 };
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
  const guard = (req, res, next) => {
    const { ownerId, error } = resolveOwnerId(req, pick(req));
    if (error) return res.status(error).json({ success: false, message: OWNER_ERRORS[error] });
    req.ownerId = ownerId;
    next();
  };
  guard.guard = "owner"; /* read by tests/routeInventory.test.js */
  return guard;
}

/* ── Self-or-admin (orders/payments) ── */

/* For authenticated routes addressed by a user id (orders/payments) */
function canAccess(user, ownerId) {
  return user.role === "admin" || String(user._id) === String(ownerId);
}

function requireSelfOrAdmin(param) {
  const guard = (req, res, next) => {
    if (!isObjectId(req.params[param])) return res.status(404).json({ success: false, message: "Not found" });
    if (canAccess(req.user, req.params[param])) return next();
    res.status(403).json({ success: false, message: OWNER_ERRORS[403] });
  };
  guard.guard = "owner"; /* read by tests/routeInventory.test.js */
  return guard;
}

module.exports = { resolveOwnerId, ownerFrom, canAccess, requireSelfOrAdmin };
