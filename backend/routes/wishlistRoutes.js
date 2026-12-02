const express       = require("express");
const Wishlist      = require("../models/Wishlist");
const Product       = require("../models/Product");
const { adminOnly } = require("../middleware/auth");

const router = express.Router();

/* ══════════════════════════════════════════════════════════
   GET /api/wishlist — all wishlists (admin dashboard)
══════════════════════════════════════════════════════════ */
router.get("/all", ...adminOnly, async (req, res) => {
  try {
    const wishlists = await Wishlist.find().populate("products", "name image price category");
    res.json({ success: true, message: "All wishlists", data: wishlists });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/wishlist?userId=... — one user's wishlist
   Returns populated product documents.
══════════════════════════════════════════════════════════ */
router.get("/", async (req, res) => {
  try {
    const userId = req.query.userId;
    if (!userId) return res.status(400).json({ success: false, message: "userId query param is required" });

    const wl = await Wishlist.findOne({ user: userId }).populate("products");
    res.json({
      success: true,
      message: "Wishlist loaded",
      data: wl ? wl.products : [],
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/wishlist — add item   Body: { userId, productId }
══════════════════════════════════════════════════════════ */
router.post("/", async (req, res) => {
  try {
    const { userId, productId } = req.body;
    if (!userId || !productId) {
      return res.status(400).json({ success: false, message: "userId and productId are required" });
    }
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });

    let wl = await Wishlist.findOne({ user: userId });
    if (!wl) wl = new Wishlist({ user: userId, products: [] });

    if (!wl.products.some((id) => id.toString() === productId)) {
      wl.products.push(productId);
      await wl.save();
    }

    await wl.populate("products");
    res.status(201).json({ success: true, message: "Added to wishlist", data: wl.products });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/wishlist — replace items
   Body: { userId, productIds: [...] }
══════════════════════════════════════════════════════════ */
const updateWishlist = async (req, res) => {
  try {
    const { userId, productIds = [] } = req.body;
    if (!userId) return res.status(400).json({ success: false, message: "userId is required" });

    let wl = await Wishlist.findOne({ user: userId });
    if (!wl) wl = new Wishlist({ user: userId, products: [] });

    wl.products = productIds;
    await wl.save();
    await wl.populate("products");

    res.json({ success: true, message: "Wishlist updated", data: wl.products });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
router.put("/", updateWishlist);
router.patch("/", updateWishlist);

/* ══════════════════════════════════════════════════════════
   POST /api/wishlist/toggle — toggle item   Body: { userId, productId }
══════════════════════════════════════════════════════════ */
router.post("/toggle", async (req, res) => {
  try {
    const { userId, productId } = req.body;
    if (!userId || !productId) {
      return res.status(400).json({ success: false, message: "userId and productId are required" });
    }

    let wl = await Wishlist.findOne({ user: userId });
    if (!wl) wl = new Wishlist({ user: userId, products: [] });

    const idx = wl.products.findIndex((id) => id.toString() === productId);
    let added;
    if (idx > -1) {
      wl.products.splice(idx, 1);
      added = false;
    } else {
      wl.products.push(productId);
      added = true;
    }
    await wl.save();
    await wl.populate("products");

    res.json({
      success: true,
      message: added ? "Added to wishlist" : "Removed from wishlist",
      data: wl.products,
      added,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   DELETE /api/wishlist/clear/:userId — clear entire wishlist
══════════════════════════════════════════════════════════ */
router.delete("/clear/:userId", async (req, res) => {
  try {
    await Wishlist.findOneAndDelete({ user: req.params.userId });
    res.json({ success: true, message: "Wishlist cleared", data: [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   DELETE /api/wishlist/:productId?userId=... — remove one item
══════════════════════════════════════════════════════════ */
router.delete("/:productId", async (req, res) => {
  try {
    const userId = req.query.userId || req.body?.userId;
    if (!userId) return res.status(400).json({ success: false, message: "userId is required (query or body)" });

    const wl = await Wishlist.findOne({ user: userId });
    if (wl) {
      wl.products = wl.products.filter((id) => id.toString() !== req.params.productId);
      await wl.save();
      await wl.populate("products");
      var items = wl.products;
    } else {
      var items = [];
    }

    res.json({ success: true, message: "Removed from wishlist", data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
