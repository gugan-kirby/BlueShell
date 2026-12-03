const express                           = require("express");
const Payment                           = require("../models/Payment");
const Order                             = require("../models/Order");
const { adminOnly, authenticate }       = require("../middleware/auth");
const { canAccess, requireSelfOrAdmin } = require("../middleware/owner");
const { isObjectId }                    = require("../utils/ids");

const router = express.Router();

/* ══════════════════════════════════════════════════════════
   GET /api/payments/all — all payments (admin dashboard)
══════════════════════════════════════════════════════════ */
router.get("/all", ...adminOnly, async (req, res) => {
  try {
    const payments = await Payment.find()
      .populate("user", "name email")
      .populate("order", "totalPrice status paymentMethod")
      .sort({ createdAt: -1 });
    res.json({ success: true, message: "Payments loaded", data: payments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/payments/user/:userId — one user's payments
══════════════════════════════════════════════════════════ */
router.get("/user/:userId", authenticate, requireSelfOrAdmin("userId"), async (req, res) => {
  try {
    const payments = await Payment.find({ user: req.params.userId })
      .populate("order", "orderItems totalPrice status")
      .sort({ createdAt: -1 });
    res.json({ success: true, message: "User payments loaded", data: payments });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/payments — create payment
   Body: { orderId, paymentMethod, paymentDetails? }
   Simulated gateway: COD → Pending, others → Success.
══════════════════════════════════════════════════════════ */
router.post("/", authenticate, async (req, res) => {
  try {
    const { orderId, paymentMethod, paymentDetails } = req.body;
    if (!orderId || !paymentMethod) {
      return res.status(400).json({ success: false, message: "orderId and paymentMethod are required" });
    }

    if (!isObjectId(orderId)) return res.status(404).json({ success: false, message: "Order not found" });

    const order = await Order.findById(orderId);
    if (!order || !canAccess(req.user, order.user)) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }

    const transactionId = "TXN" + Date.now() + Math.floor(Math.random() * 1000);
    let status = "Success";
    if (paymentMethod === "COD") status = "Pending";

    const payment = await Payment.create({
      user:           order.user,
      order:          orderId,
      paymentMethod,
      amount:         order.totalPrice,
      status,
      transactionId,
      paymentDetails: {
        upiId:      paymentDetails?.upiId      || null,
        cardLast4:  paymentDetails?.cardLast4  || null,
        bankName:   paymentDetails?.bankName   || null,
        walletName: paymentDetails?.walletName || null,
      },
      billingAddress: order.shippingAddress,
      paidAt:         status === "Success" ? new Date() : null,
    });

    order.paymentStatus = status;
    await order.save();

    res.status(201).json({ success: true, message: "Payment created", data: payment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PATCH /api/payments/:id/verify — verify a pending payment
══════════════════════════════════════════════════════════ */
router.patch("/:id/verify", ...adminOnly, async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found" });

    if (payment.status === "Refunded") {
      return res.status(400).json({ success: false, message: "Cannot verify a refunded payment" });
    }

    payment.status = "Success";
    payment.paidAt = new Date();
    await payment.save();

    /* Keep the linked order in sync */
    await Order.findByIdAndUpdate(payment.order, { paymentStatus: "Success" });

    res.json({ success: true, message: "Payment verified successfully", data: payment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   GET /api/payments/:id — single payment
══════════════════════════════════════════════════════════ */
router.get("/:id", authenticate, async (req, res) => {
  try {
    if (!isObjectId(req.params.id)) return res.status(404).json({ success: false, message: "Payment not found" });
    const payment = await Payment.findById(req.params.id)
      .populate("order")
      .populate("user", "name email");
    if (!payment || !canAccess(req.user, payment.user?._id ?? payment.user)) {
      return res.status(404).json({ success: false, message: "Payment not found" });
    }
    res.json({ success: true, message: "Payment loaded", data: payment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

/* ══════════════════════════════════════════════════════════
   PUT & PATCH /api/payments/:id/status — update status
   Body: { status } — Pending | Processing | Success | Failed | Refunded
══════════════════════════════════════════════════════════ */
const updateStatus = async (req, res) => {
  try {
    const { status } = req.body;
    const valid = ["Pending", "Processing", "Success", "Failed", "Refunded"];
    if (!valid.includes(status)) {
      return res.status(400).json({ success: false, message: `Invalid status. Use one of: ${valid.join(", ")}` });
    }
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found" });

    payment.status = status;
    payment.paidAt = status === "Success" ? new Date() : null;
    await payment.save();

    /* Keep the linked order's paymentStatus in sync */
    const orderMap = { Success: "Success", Failed: "Failed", Refunded: "Refunded" };
    if (orderMap[status]) {
      await Order.findByIdAndUpdate(payment.order, { paymentStatus: orderMap[status] });
    }

    res.json({ success: true, message: `Payment marked as ${status}`, data: payment });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};
router.put("/:id/status", ...adminOnly, updateStatus);
router.patch("/:id/status", ...adminOnly, updateStatus);

module.exports = router;
