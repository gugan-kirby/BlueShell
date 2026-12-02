const express       = require("express");
const Cart          = require("../models/Cart");
const Product       = require("../models/Product");
const { adminOnly } = require("../middleware/auth");

const router  = express.Router();
const COUPONS = { BLUESHELL10: 0.10, WELCOME20: 0.20, SAVE500: 500 };

/* Shared totals helper */
function computeTotals(cart) {
  const subtotal = cart.items.reduce((s, i) => s + i.price * i.quantity, 0);
  const discountAmount = Math.min(cart.discountAmount || 0, subtotal);
  const total = Math.max(0, subtotal - discountAmount);
  return {
    items:          cart.items,
    coupon:         cart.coupon,
    subtotal:       Math.round(subtotal),
    discountAmount: Math.round(discountAmount),
    total:          Math.round(total),
    itemCount:      cart.items.reduce((s, i) => s + i.quantity, 0),
  };
}

/* ══════════════════════════════════════════════════════════
   GET /api/cart — all carts (admin dashboard)
══════════════════════════════════════════════════════════ */
router.get("/", ...adminOnly, async (req, res) => {
  try {
    const carts = await Cart.find().populate("items.product", "name image price stock category");
    res.json({ success: true, message: "All carts", data: carts });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/cart/:userId — one user's cart with totals
══════════════════════════════════════════════════════════ */
router.get("/:userId", async (req, res) => {
  try {
    let cart = await Cart.findOne({ user: req.params.userId }).populate("items.product", "name image price stock category");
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
router.post("/", async (req, res) => {
  try {
    const { userId, productId, quantity = 1 } = req.body;
    if (!userId || !productId) {
      return res.status(400).json({ success: false, message: "userId and productId are required" });
    }
    const product = await Product.findById(productId);
    if (!product) return res.status(404).json({ success: false, message: "Product not found" });

    let cart = await Cart.findOne({ user: userId });
    if (!cart) cart = new Cart({ user: userId, items: [] });

    const idx = cart.items.findIndex((i) => i.product.toString() === productId);
    if (idx > -1) {
      cart.items[idx].quantity += Number(quantity);
    } else {
      cart.items.push({ product: productId, quantity: Number(quantity), price: product.price });
    }
    await cart.save();

    cart = await Cart.findOne({ user: userId }).populate("items.product", "name image price stock category");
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
    const { quantity } = req.body;
    const cart = await Cart.findOne({ user: req.params.userId });
    if (!cart) return res.status(404).json({ success: false, message: "Cart not found" });

    const idx = cart.items.findIndex((i) => i.product.toString() === req.params.productId);
    if (idx === -1) return res.status(404).json({ success: false, message: "Item not in cart" });

    if (Number(quantity) <= 0) {
      cart.items.splice(idx, 1);
    } else {
      cart.items[idx].quantity = Number(quantity);
    }
    await cart.save();

    const fresh = await Cart.findOne({ user: req.params.userId }).populate("items.product", "name image price stock category");
    res.json({ success: true, message: "Cart updated", data: fresh ? computeTotals(fresh) : computeTotals(cart) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
router.put("/:userId/items/:productId", updateCartItem);
router.patch("/:userId/items/:productId", updateCartItem);

/* Legacy-style alias: PUT /api/cart/:productId?userId=... */
const updateCartItemAlias = async (req, res) => {
  req.params.userId = req.query.userId || req.body?.userId;
  return updateCartItem(req, res);
};
router.put("/:productId", updateCartItemAlias);
router.patch("/:productId", updateCartItemAlias);

/* ══════════════════════════════════════════════════════════
   DELETE /api/cart/clear/:userId — clear entire cart
══════════════════════════════════════════════════════════ */
router.delete("/clear/:userId", async (req, res) => {
  try {
    await Cart.findOneAndDelete({ user: req.params.userId });
    res.json({ success: true, message: "Cart cleared" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   DELETE /api/cart/:userId/items/:productId — remove item
══════════════════════════════════════════════════════════ */
router.delete("/:userId/items/:productId", async (req, res) => {
  try {
    const cart = await Cart.findOne({ user: req.params.userId });
    if (!cart) return res.status(404).json({ success: false, message: "Cart not found" });

    cart.items = cart.items.filter((i) => i.product.toString() !== req.params.productId);
    await cart.save();

    const fresh = await Cart.findOne({ user: req.params.userId }).populate("items.product", "name image price stock category");
    res.json({ success: true, message: "Item removed from cart", data: fresh ? computeTotals(fresh) : computeTotals(cart) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/cart/coupon — apply coupon   Body: { userId, code }
══════════════════════════════════════════════════════════ */
router.post("/coupon", async (req, res) => {
  try {
    const { userId, code } = req.body;
    const rule = COUPONS[String(code || "").toUpperCase()];
    if (!rule) return res.status(400).json({ success: false, message: "Invalid coupon code" });

    const cart = await Cart.findOne({ user: userId });
    if (!cart) return res.status(404).json({ success: false, message: "Cart not found" });

    const subtotal = cart.items.reduce((s, i) => s + i.price * i.quantity, 0);
    cart.coupon = String(code).toUpperCase();
    cart.discountAmount = rule < 1 ? subtotal * rule : Math.min(rule, subtotal);
    await cart.save();

    res.json({
      success: true,
      message: "Coupon applied",
      data: { coupon: cart.coupon, discountAmount: Math.round(cart.discountAmount) },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   DELETE /api/cart/:productId?userId=... — legacy-style alias
══════════════════════════════════════════════════════════ */
router.delete("/:productId", async (req, res) => {
  try {
    const userId = req.query.userId || req.body?.userId;
    if (!userId) return res.status(400).json({ success: false, message: "userId is required (query or body)" });

    const cart = await Cart.findOne({ user: userId });
    if (!cart) return res.status(404).json({ success: false, message: "Cart not found" });

    cart.items = cart.items.filter((i) => i.product.toString() !== req.params.productId);
    await cart.save();

    const fresh = await Cart.findOne({ user: userId }).populate("items.product", "name image price stock category");
    res.json({ success: true, message: "Item removed from cart", data: fresh ? computeTotals(fresh) : computeTotals(cart) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
