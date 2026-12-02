const jwt    = require("jsonwebtoken");
const config = require("../config/env");

/* Token carries the user id and token version; the role and version are checked
   against the DB on every request, so demotions, deletions and password changes
   take effect immediately. */
function signToken(user) {
  if (typeof user.tokenVersion !== "number") throw new Error("signToken requires a user with a numeric tokenVersion");
  return jwt.sign({ sub: String(user._id), ver: user.tokenVersion }, config.jwtSecret, {
    expiresIn: config.jwtExpiresIn,
    algorithm: "HS256",
  });
}

function verifyToken(token) {
  return jwt.verify(token, config.jwtSecret, { algorithms: ["HS256"] });
}

module.exports = { signToken, verifyToken };
