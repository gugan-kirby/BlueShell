const express         = require("express");
const Order           = require("../models/Order");
const Cart            = require("../models/Cart");
const Product         = require("../models/Product");
const Payment         = require("../models/Payment");
const { adminOnly }   = require("../middleware/auth");
const { discountFor } = require("../utils/pricing");

const router = express.Router();

/* 
   POST /api/orders — place order from a user's cart
   Body: { userId, shippingAddress, paymentMethod }
 */
router.post("/", async (req, res) => {
  try {
    const { userId, shippingAddress, paymentMethod } = req.body;
    if (!userId || !shippingAddress || !paymentMethod) {
      return res.status(400).json({ success: false, message: "userId, shippingAddress and paymentMethod are required" });
    }
    if (!/^[0-9a-f]{24}$/i.test(String(userId))) {
      return res.status(400).json({ success: false, message: "Please sign in with your BlueShell account to place an order", code: "SIGN_IN_REQUIRED" });
    }

    const cart = await Cart.findOne({ user: userId }).populate("items.product");
    if (!cart || cart.items.length === 0) {
      return res.status(400).json({ success: false, message: "Cart is empty" });
    }

    const required = ["name", "phone", "street", "city", "state", "pincode"];
    const missing = required.filter((f) => !shippingAddress[f]);
    if (missing.length) {
      return res.status(400).json({ success: false, message: `Shipping address missing: ${missing.join(", ")}` });
    }

    const orderItems = cart.items.map((item) => ({
      product:  item.product._id,
      name:     item.product.name,
      image:    item.product.image,
      price:    item.price,
      quantity: item.quantity,
    }));

    const itemsPrice     = cart.items.reduce((s, i) => s + i.price * i.quantity, 0);
    const deliveryFee    = itemsPrice >= 999 ? 0 : 99;
    const discountAmount = discountFor(cart.coupon, itemsPrice);
    const totalPrice     = Math.max(0, itemsPrice - discountAmount) + deliveryFee;

    const order = await Order.create({
      user:            userId,
      orderItems,
      shippingAddress,
      paymentMethod,
      itemsPrice,
      deliveryFee,
      discountAmount,
      totalPrice,
      coupon:          cart.coupon || null,
      status:          "Pending",
      paymentStatus:   paymentMethod === "COD" ? "Pending" : "Success",
    });

    /* Simulated gateway: COD stays Pending, everything else succeeds instantly */
    const transactionId = "TXN" + Date.now() + Math.floor(Math.random() * 1000);
    await Payment.create({
      user:           userId,
      order:          order._id,
      paymentMethod,
      amount:         totalPrice,
      status:         paymentMethod === "COD" ? "Pending" : "Success",
      transactionId,
      billingAddress: shippingAddress,
      paidAt:         paymentMethod === "COD" ? null : new Date(),
    });

    /* Clear the cart after a successful order */
    await Cart.findOneAndDelete({ user: userId });

    res.status(201).json({ success: true, message: "Order placed successfully", data: order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ── Specific paths BEFORE /:id ── */

/* GET /api/orders/user/:userId */
router.get("/user/:userId", async (req, res) => {
  try {
    const orders = await Order.find({ user: req.params.userId })
      .sort({ createdAt: -1 })
      .populate("orderItems.product", "name image");
    res.json({ success: true, message: "User orders loaded", data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/orders — ALL orders (admin dashboard)
══════════════════════════════════════════════════════════ */
router.get("/", ...adminOnly, async (req, res) => {
  try {
    const orders = await Order.find().populate("user", "name email").sort({ createdAt: -1 });
    res.json({ success: true, message: "Orders loaded", data: orders });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/orders/:id — single order with customer info
══════════════════════════════════════════════════════════ */
router.get("/:id", async (req, res) => {
  try {
    const order = await Order.findById(req.params.id).populate("user", "name email phone");
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    res.json({ success: true, message: "Order loaded", data: order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/orders/:id/status — update status
   Body: { status }
══════════════════════════════════════════════════════════ */
const updateStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const valid = ["Pending", "Confirmed", "Processing", "Shipped", "Out for Delivery", "Delivered", "Cancelled"];
    if (!valid.includes(status)) {
      return res.status(400).json({ success: false, message: `Invalid status. Use one of: ${valid.join(", ")}` });
    }
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });

    order.status = status;
    if (status === "Delivered") {
      order.deliveredAt   = new Date();
      order.paymentStatus = "Success";
    }
    if (status === "Cancelled") {
      order.cancelledAt   = new Date();
      if (order.paymentStatus === "Pending") order.paymentStatus = "Failed";
    }
    await order.save();

    res.json({ success: true, message: `Order marked as ${status}`, data: order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
router.put("/:id/status", ...adminOnly, updateStatus);
router.patch("/:id/status", ...adminOnly, updateStatus);

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/orders/:id/cancel — cancel an order
══════════════════════════════════════════════════════════ */
const cancelOrder = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    if (["Delivered", "Cancelled"].includes(order.status)) {
      return res.status(400).json({ success: false, message: `Cannot cancel an order that is already ${order.status}` });
    }
    order.status = "Cancelled";
    order.cancelledAt = new Date();
    if (order.paymentStatus === "Pending") order.paymentStatus = "Failed";
    await order.save();

    res.json({ success: true, message: "Order cancelled", data: order });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
router.put("/:id/cancel", cancelOrder);
router.patch("/:id/cancel", cancelOrder);

/* ══════════════════════════════════════════════════════════
   DELETE /api/orders/:id — delete order permanently (admin)
══════════════════════════════════════════════════════════ */
router.delete("/:id", ...adminOnly, async (req, res) => {
  try {
    const order = await Order.findByIdAndDelete(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    await Payment.deleteMany({ order: order._id });
    res.json({ success: true, message: "Order deleted successfully" });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
