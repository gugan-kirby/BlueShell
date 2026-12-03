const config    = require("./config/env");
const connectDB = require("./config/db");
const app       = require("./app");
const { expireUnpaidOrders } = require("./services/orderPayments");

/* Fail fast on missing configuration before accepting traffic */
config.validate();

connectDB();

/* Auto-cancel unpaid online orders every minute (never in tests: tests don't load server.js) */
setInterval(() => {
  expireUnpaidOrders().then((n) => { if (n) console.log(`Expired ${n} unpaid online order(s)`); })
    .catch((err) => console.error("Expiry sweep failed:", err.message));
}, 60 * 1000).unref();

app.listen(config.port, () => console.log(`🚀 Server running on http://localhost:${config.port}`));
