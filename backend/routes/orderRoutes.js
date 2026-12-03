const express                           = require("express");
const Order                             = require("../models/Order");
const Cart                              = require("../models/Cart");
const Product                           = require("../models/Product");
const Payment                           = require("../models/Payment");
const { adminOnly, authenticate }       = require("../middleware/auth");
const { canAccess, requireSelfOrAdmin } = require("../middleware/owner");
const { isObjectId }                    = require("../utils/ids");
const { discountFor }                   = require("../utils/pricing");
const { restoreCart }                   = require("../utils/cart");
const { ONLINE_PAYMENT_WINDOW_MS }      = require("../config/payments");
const { sendError }                     = require("../utils/http");
const config                            = require("../config/env");

const router = express.Router();

/* UPI/Card/NetBanking stay in the schema for old orders; new orders are COD or Razorpay (Online) */
const NEW_ORDER_METHODS = ["COD", "Online"];
const ADDRESS_FIELDS  = ["name", "phone", "street", "city", "state", "pincode"];
const ADDRESS_MAX_LEN = 200;
const PINCODE_RE      = /^\d{6}$/;
const PHONE_RE        = /^[0-9+\-\s]{7,15}$/;

/* Owners may cancel only before the order ships (statuses ahead of "Shipped") */
const STATUSES        = Order.schema.path("status").enumValues;
const CANCELLABLE     = STATUSES.slice(0, STATUSES.indexOf("Shipped"));

/* Owner-or-admin lookup; foreign or malformed ids look like missing ones (no id probing) */
async function findAccessibleOrder(req, buildQuery) {
  if (!isObjectId(req.params.id)) return null;
  const order = await buildQuery(req.params.id);
  if (!order || !canAccess(req.user, order.user?._id ?? order.user)) return null;
  return order;
}

/* 
   POST /api/orders — place order from a user's cart
   Body: { shippingAddress, paymentMethod } — the user comes from the token
 */
router.post("/", authenticate, async (req, res) => {
  try {
    const { shippingAddress, paymentMethod } = req.body;
    const userId = String(req.user._id);
    if (!shippingAddress || typeof shippingAddress !== "object" || Array.isArray(shippingAddress)) {
      return res.status(400).json({ success: false, message: "shippingAddress is required" });
    }
    if (!NEW_ORDER_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: `paymentMethod must be one of: ${NEW_ORDER_METHODS.join(", ")}` });
    }
    /* Checked before the cart is claimed: an Online order nobody can pay would strand the cart */
    if (paymentMethod === "Online" && !config.razorpay.enabled) {
      return res.status(503).json({ success: false, message: "Online payment is not available" });
    }
    const missing = ADDRESS_FIELDS.filter((f) => typeof shippingAddress[f] !== "string" || !shippingAddress[f].trim());
    if (missing.length) {
      return res.status(400).json({ success: false, message: `Shipping address missing: ${missing.join(", ")}` });
    }
    const address = Object.fromEntries(ADDRESS_FIELDS.map((f) => [f, shippingAddress[f].trim()]));
    if (ADDRESS_FIELDS.some((f) => address[f].length > ADDRESS_MAX_LEN)) {
      return res.status(400).json({ success: false, message: `Shipping address fields must be at most ${ADDRESS_MAX_LEN} characters` });
    }
    if (!PINCODE_RE.test(address.pincode)) {
      return res.status(400).json({ success: false, message: "Pincode must be 6 digits" });
    }
    if (!PHONE_RE.test(address.phone)) {
      return res.status(400).json({ success: false, message: "Phone must be 7 to 15 digits (digits, +, - and spaces only)" });
    }

    /* Claim the cart atomically: concurrent checkouts can only win it once */
    const cart = await Cart.findOneAndDelete({ user: userId, "items.0": { $exists: true } });
    if (!cart) {
      return res.status(400).json({ success: false, message: "Cart is empty" });
    }

    const snapshot = cart.toObject(); /* unpopulated, for restoring the cart on failure */
    let order;
    let restorable = snapshot; /* narrowed to still-existing products once the cart is populated */
    try {
      await cart.populate("items.product");
      const available = (item) => item.product && item.product.status === "Active";
      if (!cart.items.every(available)) {
        const live = new Set(cart.items.filter(available).map((i) => String(i.product._id)));
        restorable = { ...snapshot, items: snapshot.items.filter((i) => live.has(String(i.product))) };
        await restoreCart(restorable);
        return res.status(400).json({ success: false, message: "Some items in your cart are no longer available" });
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

      order = await Order.create({
        user:            userId,
        orderItems,
        shippingAddress: address,
        paymentMethod,
        itemsPrice,
        deliveryFee,
        discountAmount,
        totalPrice,
        coupon:          cart.coupon || null,
        status:          "Pending",
        /* Online orders are paid only once Razorpay confirms (services/orderPayments.js) */
        paymentStatus:   "Pending",
        paymentExpiresAt: paymentMethod === "Online" ? new Date(Date.now() + ONLINE_PAYMENT_WINDOW_MS) : null,
      });

      await Payment.create({
        user:           userId,
        order:          order._id,
        paymentMethod,
        amount:         totalPrice,
        status:         "Pending",
        provider:       paymentMethod === "Online" ? "razorpay" : null,
        transactionId:  null,
        billingAddress: address,
        paidAt:         null,
      });
    } catch (err) {
      if (order) await Order.findByIdAndDelete(order._id).catch(() => {});
      await restoreCart(restorable);
      throw err;
    }
    res.status(201).json({ success: true, message: "Order placed successfully", data: order });
  } catch (err) {
    sendError(res, err);
  }
});

/* ── Specific paths BEFORE /:id ── */

/* GET /api/orders/user/:userId */
router.get("/user/:userId", authenticate, requireSelfOrAdmin("userId"), async (req, res) => {
  try {
    const orders = await Order.find({ user: req.params.userId })
      .sort({ createdAt: -1 })
      .populate("orderItems.product", "name image");
    res.json({ success: true, message: "User orders loaded", data: orders });
  } catch (err) {
    sendError(res, err);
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
    sendError(res, err);
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/orders/:id — single order with customer info
══════════════════════════════════════════════════════════ */
router.get("/:id", authenticate, async (req, res) => {
  try {
    const order = await findAccessibleOrder(req, (id) => Order.findById(id).populate("user", "name email phone"));
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    res.json({ success: true, message: "Order loaded", data: order });
  } catch (err) {
    sendError(res, err);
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
    if (order.status === "Cancelled") {
      return res.status(409).json({ success: false, message: "Order is already cancelled" });
    }
    /* An unpaid online order can only be cancelled: it must not be confirmed, shipped or delivered */
    if (order.paymentMethod === "Online" && order.paymentStatus !== "Success" && status !== "Cancelled") {
      return res.status(409).json({ success: false, message: "Online order is not paid" });
    }

    const set = { status };
    if (status === "Delivered") {
      set.deliveredAt = new Date();
      /* COD is collected on delivery; an Online order is paid only when Razorpay confirms it */
      if (order.paymentMethod !== "Online") set.paymentStatus = "Success";
    }
    if (status === "Cancelled") {
      set.cancelledAt = new Date();
      if (order.paymentStatus === "Pending") set.paymentStatus = "Failed";
    }
    /* Conditional on the paymentStatus we read: a Razorpay payment confirmed meanwhile must not be overwritten */
    const updated = await Order.findOneAndUpdate(
      { _id: order._id, paymentStatus: order.paymentStatus },
      { $set: set },
      { new: true }
    );
    if (!updated) return res.status(409).json({ success: false, message: "Order was updated meanwhile; please try again" });
    if (status === "Cancelled") {
      await Payment.updateMany({ order: order._id, status: "Pending" }, { status: "Failed" });
    }

    res.json({ success: true, message: `Order marked as ${status}`, data: updated });
  } catch (err) {
    sendError(res, err);
  }
};
router.put("/:id/status", ...adminOnly, updateStatus);
router.patch("/:id/status", ...adminOnly, updateStatus);

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/orders/:id/cancel — cancel an order
══════════════════════════════════════════════════════════ */
const cancelOrder = async (req, res) => {
  try {
    const order = await findAccessibleOrder(req, (id) => Order.findById(id));
    if (!order) return res.status(404).json({ success: false, message: "Order not found" });
    if (["Delivered", "Cancelled"].includes(order.status)) {
      return res.status(400).json({ success: false, message: `Cannot cancel an order that is already ${order.status}` });
    }
    if (req.user.role !== "admin" && !CANCELLABLE.includes(order.status)) {
      return res.status(400).json({ success: false, message: "This order can no longer be cancelled" });
    }
    /* Refund-on-cancel is not built yet: a paid online order is cancelled by support */
    if (order.paymentMethod === "Online" && order.paymentStatus === "Success" && req.user.role !== "admin") {
      return res.status(400).json({ success: false, message: "Contact support to cancel a paid order" });
    }
    /* Conditional on the state we checked: a Razorpay payment confirmed meanwhile must not be overwritten */
    const cancelled = await Order.findOneAndUpdate(
      { _id: order._id, status: order.status, paymentStatus: order.paymentStatus },
      { $set: {
        status:        "Cancelled",
        cancelledAt:   new Date(),
        paymentStatus: order.paymentStatus === "Pending" ? "Failed" : order.paymentStatus,
      } },
      { new: true }
    );
    if (!cancelled) return res.status(409).json({ success: false, message: "Order was updated meanwhile; please try again" });
    await Payment.updateMany({ order: order._id, status: "Pending" }, { status: "Failed" });

    res.json({ success: true, message: "Order cancelled", data: cancelled });
  } catch (err) {
    sendError(res, err);
  }
};
router.put("/:id/cancel", authenticate, cancelOrder);
router.patch("/:id/cancel", authenticate, cancelOrder);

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
    sendError(res, err);
  }
});

module.exports = router;
