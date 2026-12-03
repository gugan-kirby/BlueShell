const express                                         = require("express");
const Cart                                            = require("../models/Cart");
const Product                                         = require("../models/Product");
const { adminOnly, optionalAuth }                     = require("../middleware/auth");
const { ownerFrom }                                   = require("../middleware/owner");
const { isObjectId }                                  = require("../utils/ids");
const { normalizeCoupon, isValidCoupon, discountFor } = require("../utils/pricing");

const router  = express.Router();

const fromParam = ownerFrom((req) => req.params.userId);
const fromBody  = ownerFrom((req) => req.body?.userId);
const fromQuery = ownerFrom((req) => req.query.userId || req.body?.userId);

const MAX_QTY = 99;

/* Accept only whole numbers given as a number or a digit string */
function parseQty(value) {
  if (typeof value === "number" && Number.isInteger(value)) return value;
  if (typeof value === "string" && /^\d+$/.test(value)) return Number(value);
  return NaN;
}

/* A line is buyable only while its product exists and is Active, matching what checkout will accept */
const isBuyable = (item) => item.product?.status === "Active";

/* Shared totals helper: lists and totals only what checkout would actually buy */
function computeTotals(cart) {
  const items    = cart.items.filter(isBuyable);
  const subtotal = items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discountAmount = discountFor(cart.coupon, subtotal);
  const total = Math.max(0, subtotal - discountAmount);
  return {
    items,
    coupon:         cart.coupon,
    subtotal:       Math.round(subtotal),
    discountAmount,
    total:          Math.round(total),
    itemCount:      items.reduce((s, i) => s + i.quantity, 0),
  };
}

/* ══════════════════════════════════════════════════════════
   GET /api/cart — all carts (admin dashboard)
══════════════════════════════════════════════════════════ */
router.get("/", ...adminOnly, async (req, res) => {
  try {
    const carts = await Cart.find().populate("items.product", "name image price stock category status");
    res.json({ success: true, message: "All carts", data: carts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/cart/:userId — one user's cart with totals
══════════════════════════════════════════════════════════ */
router.get("/:userId", optionalAuth, fromParam, async (req, res) => {
  try {
    let cart = await Cart.findOne({ user: req.ownerId }).populate("items.product", "name image price stock category status");
    if (!cart) {
      return res.json({
        success: true,
        message: "Cart is empty",
        data: { items: [], subtotal: 0, discountAmount: 0, total: 0, itemCount: 0, coupon: null },
      });
    }
    res.json({ success: true, message: "Cart loaded", data: computeTotals(cart) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/cart — add item   Body: { userId, productId, quantity }
══════════════════════════════════════════════════════════ */
router.post("/", optionalAuth, fromBody, async (req, res) => {
  try {
    const { productId, quantity = 1 } = req.body;
    if (!isObjectId(productId)) {
      return res.status(400).json({ success: false, message: "Invalid productId" });
    }
    const qty = parseQty(quantity);
    if (!(qty >= 1 && qty <= MAX_QTY)) {
      return res.status(400).json({ success: false, message: "Quantity must be a whole number between 1 and 99" });
    }
    const product = await Product.findById(productId);
    if (!product || product.status !== "Active") return res.status(404).json({ success: false, message: "Product not found" });

    let cart = await Cart.findOne({ user: req.ownerId });
    if (!cart) cart = new Cart({ user: req.ownerId, items: [] });

    const idx = cart.items.findIndex((i) => i.product.toString() === productId);
    if (idx > -1) {
      if (cart.items[idx].quantity + qty > MAX_QTY) {
        return res.status(400).json({ success: false, message: "Maximum 99 per item" });
      }
      cart.items[idx].quantity += qty;
    } else {
      cart.items.push({ product: productId, quantity: qty, price: product.price });
    }
    await cart.save();

    cart = await Cart.findOne({ user: req.ownerId }).populate("items.product", "name image price stock category status");
    res.status(201).json({ success: true, message: "Item added to cart", data: computeTotals(cart) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/cart/:userId/items/:productId — set quantity
   Body: { quantity }   (quantity <= 0 removes the item)
══════════════════════════════════════════════════════════ */
const updateCartItem = async (req, res) => {
  try {
    const qty = parseQty(req.body.quantity);
    if (qty !== 0 && !(qty >= 1 && qty <= MAX_QTY)) {
      return res.status(400).json({ success: false, message: "Quantity must be a whole number between 0 and 99" });
    }
    const cart = await Cart.findOne({ user: req.ownerId });
    if (!cart) return res.status(404).json({ success: false, message: "Cart not found" });

    const idx = cart.items.findIndex((i) => i.product.toString() === req.params.productId);
    if (idx === -1) return res.status(404).json({ success: false, message: "Item not in cart" });

    /* Removing is always allowed; raising a quantity needs a live product */
    if (qty > 0 && !(await Product.exists({ _id: req.params.productId, status: "Active" }))) {
      return res.status(404).json({ success: false, message: "Product not found" });
    }

    if (qty === 0) {
      cart.items.splice(idx, 1);
    } else {
      cart.items[idx].quantity = qty;
    }
    await cart.save();

    const fresh = await Cart.findOne({ user: req.ownerId }).populate("items.product", "name image price stock category status");
    res.json({ success: true, message: "Cart updated", data: fresh ? computeTotals(fresh) : computeTotals(cart) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
router.put("/:userId/items/:productId", optionalAuth, fromParam, updateCartItem);
router.patch("/:userId/items/:productId", optionalAuth, fromParam, updateCartItem);

/* Legacy-style alias: PUT /api/cart/:productId?userId=... */
router.put("/:productId", optionalAuth, fromQuery, updateCartItem);
router.patch("/:productId", optionalAuth, fromQuery, updateCartItem);

/* ══════════════════════════════════════════════════════════
   DELETE /api/cart/clear/:userId — clear entire cart
══════════════════════════════════════════════════════════ */
router.delete("/clear/:userId", optionalAuth, fromParam, async (req, res) => {
  try {
    await Cart.findOneAndDelete({ user: req.ownerId });
    res.json({ success: true, message: "Cart cleared" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   DELETE /api/cart/:userId/items/:productId — remove item
══════════════════════════════════════════════════════════ */
router.delete("/:userId/items/:productId", optionalAuth, fromParam, async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.ownerId });
    if (!cart) return res.status(404).json({ success: false, message: "Cart not found" });

    cart.items = cart.items.filter((i) => i.product.toString() !== req.params.productId);
    await cart.save();

    const fresh = await Cart.findOne({ user: req.ownerId }).populate("items.product", "name image price stock category status");
    res.json({ success: true, message: "Item removed from cart", data: fresh ? computeTotals(fresh) : computeTotals(cart) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/cart/coupon — apply coupon   Body: { userId, code }
══════════════════════════════════════════════════════════ */
router.post("/coupon", optionalAuth, fromBody, async (req, res) => {
  try {
    const { code } = req.body;
    if (!isValidCoupon(code)) return res.status(400).json({ success: false, message: "Invalid coupon code" });

    const cart = await Cart.findOne({ user: req.ownerId }).populate("items.product", "name image price stock category status");
    if (!cart) return res.status(404).json({ success: false, message: "Cart not found" });

    cart.coupon = normalizeCoupon(code);
    await cart.save();

    /* Same buyable-only totals as GET /:userId */
    res.json({
      success: true,
      message: "Coupon applied",
      data: { coupon: cart.coupon, discountAmount: computeTotals(cart).discountAmount },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   DELETE /api/cart/:productId?userId=... — legacy-style alias
══════════════════════════════════════════════════════════ */
router.delete("/:productId", optionalAuth, fromQuery, async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.ownerId });
    if (!cart) return res.status(404).json({ success: false, message: "Cart not found" });

    cart.items = cart.items.filter((i) => i.product.toString() !== req.params.productId);
    await cart.save();

    const fresh = await Cart.findOne({ user: req.ownerId }).populate("items.product", "name image price stock category status");
    res.json({ success: true, message: "Item removed from cart", data: fresh ? computeTotals(fresh) : computeTotals(cart) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
