require("dotenv").config();
const path           = require("path");
const express        = require("express");
const cors           = require("cors");
const connectDB      = require("./config/db");
const productRoutes  = require("./routes/productRoutes");
const authRoutes     = require("./routes/authRoutes");
const orderRoutes    = require("./routes/orderRoutes");
const cartRoutes     = require("./routes/cartRoutes");
const wishlistRoutes = require("./routes/wishlistRoutes");
const contactRoutes  = require("./routes/contactRoutes");
const paymentRoutes  = require("./routes/paymentRoutes");
const bannerRoutes   = require("./routes/bannerRoutes");
const categoryRoutes = require("./routes/categoryRoutes");
const settingsRoutes = require("./routes/settingsRoutes");
const customerRoutes = require("./routes/customerRoutes");
const adminRoutes    = require("./routes/adminRoutes");

/* ── Connect to MongoDB ── */
connectDB();

const app = express();

/* ── Middleware ── */
app.use(cors({ origin: "*" }));
app.use(express.json({ limit: "5mb" }));

/* ── Serve frontend static files ── */
app.use(express.static(path.join(__dirname, "..", "frontend")));

/* ── API Routes — no JWT, no auth middleware anywhere ── */
app.use("/api/products",  productRoutes);
app.use("/api/auth",      authRoutes);
app.use("/api/orders",    orderRoutes);
app.use("/api/cart",      cartRoutes);
app.use("/api/wishlist",  wishlistRoutes);
app.use("/api/contact",   contactRoutes);
app.use("/api/payments",  paymentRoutes);
app.use("/api/banners",   bannerRoutes);
app.use("/api/categories", categoryRoutes);
app.use("/api/settings",  settingsRoutes);
app.use("/api/customers", customerRoutes);
app.use("/api/admin",     adminRoutes);

/* ── Health check ── */
const health = (req, res) => {
  res.json({
    success: true,
    message: "BlueShell API is running 🚀",
    version: "2.0.0",
    auth:    "No JWT — simple credential validation only",
  });
};
app.get("/api", health);
app.get("/api/health", health);

/* ── Serve index.html for the root and non-API routes ── */
app.get(/^\/(?!api).*/, (req, res) => {
  res.sendFile(path.join(__dirname, "..", "frontend", "index.html"));
});

/* ── 404 handler ── */
app.use((req, res) => {
  if (req.originalUrl.startsWith("/api")) {
    return res.status(404).json({ success: false, message: `Route ${req.originalUrl} not found` });
  }
  res.sendFile(path.join(__dirname, "..", "frontend", "index.html"));
});

/* ── Global error handler ── */
app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(err.status || 500).json({ success: false, message: err.message || "Internal Server Error" });
});

const PORT = process.env.PORT || 5000;
app.listen(PORT, () => console.log(`🚀 Server running on http://localhost:${PORT}`));
