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
  get jwtExpiresIn() {
    const value = process.env.JWT_EXPIRES_IN || "7d";
    if (/^[1-9]\d*$/.test(value)) return Number(value); /* plain digits = seconds */
    if (!/^[1-9]\d*\s*[smhdwy]$/i.test(value)) {
      throw new Error("JWT_EXPIRES_IN must be a number of seconds or a timespan like 7d");
    }
    return value;
  },

  /* Hops of reverse proxies to trust for client IPs (0 = none). Never trust X-Forwarded-For blindly: it is client-controlled. */
  get trustProxy() {
    const raw = process.env.TRUST_PROXY ?? "0";
    if (!/^\d+$/.test(raw)) throw new Error("TRUST_PROXY must be a non-negative integer (number of proxy hops)");
    return Number(raw);
  },

  /* Read every required value once so startup fails fast (throws on bad config) */
  validate() {
    void config.mongoUri;
    void config.jwtSecret;
    void config.jwtExpiresIn;
    void config.trustProxy;
  },
};

module.exports = config;
