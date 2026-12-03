const express                     = require("express");
const Wishlist                    = require("../models/Wishlist");
const Product                     = require("../models/Product");
const { adminOnly, optionalAuth } = require("../middleware/auth");
const { ownerFrom }               = require("../middleware/owner");
const { isObjectId }              = require("../utils/ids");

const router = express.Router();

const fromParam = ownerFrom((req) => req.params.userId);
const fromBody  = ownerFrom((req) => req.body?.userId);
const fromQuery = ownerFrom((req) => req.query.userId || req.body?.userId);

/* Only Active products are shown; populate drops the rest, and nulls are filtered defensively */
const ACTIVE = { status: "Active" };
const live   = (products) => products.filter(Boolean);

/* ══════════════════════════════════════════════════════════
   GET /api/wishlist — all wishlists (admin dashboard)
══════════════════════════════════════════════════════════ */
router.get("/all", ...adminOnly, async (req, res) => {
  try {
    const wishlists = await Wishlist.find().populate({ path: "products", match: ACTIVE, select: "name image price category" });
    res.json({ success: true, message: "All wishlists", data: wishlists });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/wishlist?userId=... — one user's wishlist
   Returns populated product documents.
══════════════════════════════════════════════════════════ */
router.get("/", optionalAuth, fromQuery, async (req, res) => {
  try {
    const wl = await Wishlist.findOne({ user: req.ownerId }).populate({ path: "products", match: ACTIVE });
    res.json({
      success: true,
      message: "Wishlist loaded",
      data: wl ? live(wl.products) : [],
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/wishlist — add item   Body: { userId, productId }
══════════════════════════════════════════════════════════ */
router.post("/", optionalAuth, fromBody, async (req, res) => {
  try {
    const { productId } = req.body;
    if (!isObjectId(productId)) {
      return res.status(400).json({ success: false, message: "Invalid productId" });
    }
    const product = await Product.findById(productId);
    if (!product || product.status !== "Active") return res.status(404).json({ success: false, message: "Product not found" });

    let wl = await Wishlist.findOne({ user: req.ownerId });
    if (!wl) wl = new Wishlist({ user: req.ownerId, products: [] });

    if (!wl.products.some((id) => id.toString() === productId)) {
      wl.products.push(productId);
      await wl.save();
    }

    await wl.populate({ path: "products", match: ACTIVE });
    res.status(201).json({ success: true, message: "Added to wishlist", data: live(wl.products) });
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
    const { productIds = [] } = req.body;
    if (!Array.isArray(productIds) || productIds.length > 200 || !productIds.every(isObjectId)) {
      return res.status(400).json({ success: false, message: "productIds must be an array of product ids" });
    }
    const ids = [...new Set(productIds)];
    const existing = (await Product.find({ _id: { $in: ids }, status: "Active" }).select("_id")).map((p) => p._id);

    let wl = await Wishlist.findOne({ user: req.ownerId });
    if (!wl) wl = new Wishlist({ user: req.ownerId, products: [] });

    wl.products = existing;
    await wl.save();
    await wl.populate({ path: "products", match: ACTIVE });

    res.json({ success: true, message: "Wishlist updated", data: live(wl.products) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
router.put("/", optionalAuth, fromBody, updateWishlist);
router.patch("/", optionalAuth, fromBody, updateWishlist);

/* ══════════════════════════════════════════════════════════
   POST /api/wishlist/toggle — toggle item   Body: { userId, productId }
══════════════════════════════════════════════════════════ */
router.post("/toggle", optionalAuth, fromBody, async (req, res) => {
  try {
    const { productId } = req.body;
    if (!isObjectId(productId)) {
      return res.status(400).json({ success: false, message: "Invalid productId" });
    }

    let wl = await Wishlist.findOne({ user: req.ownerId });
    if (!wl) wl = new Wishlist({ user: req.ownerId, products: [] });

    const idx = wl.products.findIndex((id) => id.toString() === productId);
    let added;
    if (idx > -1) {
      wl.products.splice(idx, 1);
      added = false;
    } else {
      if (!(await Product.exists({ _id: productId, status: "Active" }))) {
        return res.status(404).json({ success: false, message: "Product not found" });
      }
      wl.products.push(productId);
      added = true;
    }
    await wl.save();
    await wl.populate({ path: "products", match: ACTIVE });

    res.json({
      success: true,
      message: added ? "Added to wishlist" : "Removed from wishlist",
      data: live(wl.products),
      added,
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   DELETE /api/wishlist/clear/:userId — clear entire wishlist
══════════════════════════════════════════════════════════ */
router.delete("/clear/:userId", optionalAuth, fromParam, async (req, res) => {
  try {
    await Wishlist.findOneAndDelete({ user: req.ownerId });
    res.json({ success: true, message: "Wishlist cleared", data: [] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   DELETE /api/wishlist/:productId?userId=... — remove one item
══════════════════════════════════════════════════════════ */
router.delete("/:productId", optionalAuth, fromQuery, async (req, res) => {
  try {
    let items = [];
    const wl = await Wishlist.findOne({ user: req.ownerId });
    if (wl) {
      wl.products = wl.products.filter((id) => id.toString() !== req.params.productId);
      await wl.save();
      await wl.populate({ path: "products", match: ACTIVE });
      items = live(wl.products);
    }

    res.json({ success: true, message: "Removed from wishlist", data: items });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
