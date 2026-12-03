const path           = require("path");
const express        = require("express");
const cors           = require("cors");
const productRoutes  = require("./routes/productRoutes");
const authRoutes     = require("./routes/authRoutes");
const orderRoutes    = require("./routes/orderRoutes");
const cartRoutes     = require("./routes/cartRoutes");
const wishlistRoutes = require("./routes/wishlistRoutes");
const contactRoutes  = require("./routes/contactRoutes");
const paymentRoutes  = require("./routes/paymentRoutes");
const razorpayRoutes = require("./routes/razorpayRoutes");
const bannerRoutes   = require("./routes/bannerRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const customerRoutes = require("./routes/customerRoutes");
const adminRoutes    = require("./routes/adminRoutes");
const { adminOnly }  = require("./middleware/auth");
const config         = require("./config/env");

const app = express();
/* 0 → false so express-rate-limit still warns (ERR_ERL_UNEXPECTED_X_FORWARDED_FOR) if we're behind an unconfigured proxy */
app.set("trust proxy", config.trustProxy || false);
const FRONTEND_DIR = path.join(__dirname, "..", "frontend");

/* ── Middleware ── */
app.use(cors({ origin: "*" }));
/* Razorpay webhook needs the exact raw bytes for its signature: mount before express.json() */
app.use("/api/payments/razorpay/webhook", express.raw({ type: "application/json", limit: "1mb" }), razorpayRoutes.webhookRouter);
app.use(express.json({ limit: "5mb" }));

/* ── Serve frontend static files ── */
app.use(express.static(FRONTEND_DIR));

/* ── API Routes ── */
app.use("/api/products",   productRoutes);
app.use("/api/auth",       authRoutes);
app.use("/api/orders",     orderRoutes);
app.use("/api/cart",       cartRoutes);
app.use("/api/wishlist",   wishlistRoutes);
app.use("/api/contact",    contactRoutes);
app.use("/api/payments/razorpay", razorpayRoutes.router); /* before /api/payments so its /:id doesn't catch these */
app.use("/api/payments",   paymentRoutes);
app.use("/api/banners",    bannerRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/settings",   settingsRoutes);
app.use("/api/customers",  ...adminOnly, customerRoutes);
app.use("/api/admin",      ...adminOnly, adminRoutes);

/* ── Health check ── */
const health = (req, res) => {
  res.json({ success: true, message: "BlueShell API is running 🚀", version: "2.0.0" });
};
app.get("/api", health);
app.get("/api/health", health);

/* ── Serve index.html for the root and non-API routes ── */
app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

/* ── 404 handler ── */
app.use((req, res) => {
  if (req.originalUrl.startsWith("/api")) {
    return res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
  }
  res.sendFile(path.join(FRONTEND_DIR, "index.html"));
});

/* ── Global error handler ── */
// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  const status = err.status || 500;
  console.error(err.stack);
  /* Client errors (bad JSON, body too large) keep their message; a 500 never exposes internals */
  res.status(status).json({ success: false, message: status < 500 ? (err.message || "Bad request") : "Internal server error" });
});

module.exports = app;
