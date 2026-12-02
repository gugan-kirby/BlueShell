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
