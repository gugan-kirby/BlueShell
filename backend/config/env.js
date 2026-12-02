const path = require("path");

/* ── Tests never read backend/.env (it holds the real database URI) ── */
if (process.env.NODE_ENV !== "test") {
  require("dotenv").config({ path: path.join(__dirname, "..", ".env") });
}

const MIN_SECRET_LENGTH   = 32;
const PLACEHOLDER_SECRETS = new Set(["change-me"]);

function required(name) {
  const value = process.env[name];
  if (!value) throw new Error(`Missing required environment variable: ${name}`);
  return value;
}

/* ── Getters re-read process.env on every access, so tests can override it ── */
const config = {
  get port()     { return Number(process.env.PORT) || 5000; },
  get mongoUri() { return required("MONGO_URI"); },
  get jwtSecret() {
    const secret = required("JWT_SECRET");
    if (PLACEHOLDER_SECRETS.has(secret) || secret.length < MIN_SECRET_LENGTH) {
      throw new Error(`JWT_SECRET must be a random string of at least ${MIN_SECRET_LENGTH} characters`);
    }
    return secret;
  },
  get jwtExpiresIn() { return process.env.JWT_EXPIRES_IN || "7d"; },

  /* Read every required value once so startup fails fast */
  validate() {
    return Boolean(config.mongoUri && config.jwtSecret);
  },
};

module.exports = config;
