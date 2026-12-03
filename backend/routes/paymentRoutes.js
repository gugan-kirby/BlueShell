const express                           = require("express");
const Payment                           = require("../models/Payment");
const Order                             = require("../models/Order");
const { adminOnly, authenticate }       = require("../middleware/auth");
const { canAccess, requireSelfOrAdmin } = require("../middleware/owner");
const { isObjectId }                    = require("../utils/ids");
const { sendError }                     = require("../utils/http");

const router = express.Router();

const PAYMENT_METHODS = Order.schema.path("paymentMethod").enumValues;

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
    sendError(res, err);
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
    sendError(res, err);
  }
});

/* ══════════════════════════════════════════════════════════
   POST /api/payments — attach details to an order's payment
   Body: { orderId, paymentMethod, paymentDetails? }
   Attaches details to the order's existing payment, or records a Pending
   payment for a legacy order that has none. It never changes an existing
   payment's status or amount, and never touches order.paymentStatus.
══════════════════════════════════════════════════════════ */
const DETAIL_TEXT_FIELDS = ["upiId", "bankName", "walletName"];
const DETAIL_MAX_LEN     = 100;

function validDetails(d) {
  if (d === undefined) return true;
  if (!d || typeof d !== "object" || Array.isArray(d)) return false;
  if (!DETAIL_TEXT_FIELDS.every((f) => d[f] === undefined || (typeof d[f] === "string" && d[f].length <= DETAIL_MAX_LEN))) return false;
  return d.cardLast4 === undefined || (typeof d.cardLast4 === "string" && /^\d{4}$/.test(d.cardLast4));
}

router.post("/", authenticate, async (req, res) => {
  try {
    const { orderId, paymentMethod, paymentDetails } = req.body;
    if (!orderId || !paymentMethod) {
      return res.status(400).json({ success: false, message: "orderId and paymentMethod are required" });
    }
    if (!isObjectId(orderId)) return res.status(404).json({ success: false, message: "Order not found" });
    if (!PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({ success: false, message: `paymentMethod must be one of: ${PAYMENT_METHODS.join(", ")}` });
    }
    if (paymentMethod === "Online") {
      return res.status(400).json({ success: false, message: "Online payments are confirmed by Razorpay" });
    }

    const order = await Order.findById(orderId);
    if (!order || !canAccess(req.user, order.user)) {
      return res.status(404).json({ success: false, message: "Order not found" });
    }
    if (paymentMethod !== order.paymentMethod) {
      return res.status(400).json({ success: false, message: "Payment method does not match the order" });
    }
    if (order.status === "Cancelled") {
      return res.status(409).json({ success: false, message: "Order is cancelled" });
    }
    if (!validDetails(paymentDetails)) {
      return res.status(400).json({ success: false, message: "Invalid paymentDetails" });
    }

    const existing = await Payment.findOne({ order: order._id }).sort({ createdAt: -1 });
    if (existing?.status === "Failed") {
      return res.status(409).json({ success: false, message: "Payment for this order has failed; contact support" });
    }
    if (existing) {
      /* Fill only details that are still empty */
      for (const f of [...DETAIL_TEXT_FIELDS, "cardLast4"]) {
        if (paymentDetails?.[f] && !existing.paymentDetails?.[f]) existing.set(`paymentDetails.${f}`, paymentDetails[f]);
      }
      await existing.save();
      return res.json({ success: true, message: "Payment already recorded", data: existing });
    }

    const transactionId = "TXN" + Date.now() + Math.floor(Math.random() * 1000);

    const payment = await Payment.create({
      user:           order.user,
      order:          order._id,
      paymentMethod,
      amount:         order.totalPrice,
      status:         "Pending", /* only an admin's verify step marks a payment Success */
      transactionId,
      paymentDetails: {
        upiId:      paymentDetails?.upiId      || null,
        cardLast4:  paymentDetails?.cardLast4  || null,
        bankName:   paymentDetails?.bankName   || null,
        walletName: paymentDetails?.walletName || null,
      },
      billingAddress: order.shippingAddress,
      paidAt:         null,
    });

    res.status(201).json({ success: true, message: "Payment created", data: payment });
  } catch (err) {
    sendError(res, err);
  }
});

/* ══════════════════════════════════════════════════════════
   PATCH /api/payments/:id/verify — verify a pending payment
══════════════════════════════════════════════════════════ */
router.patch("/:id/verify", ...adminOnly, async (req, res) => {
  try {
    const payment = await Payment.findById(req.params.id);
    if (!payment) return res.status(404).json({ success: false, message: "Payment not found" });
    /* Only Razorpay can confirm a Razorpay payment */
    if (payment.provider === "razorpay") {
      return res.status(409).json({ success: false, message: "Razorpay payments are confirmed by Razorpay, not manually" });
    }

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
    sendError(res, err);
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
    sendError(res, err);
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
    /* Razorpay payments: an admin may record Failed or Refunded (no gateway call), never Success/Pending/Processing */
    if (payment.provider === "razorpay" && ["Success", "Pending", "Processing"].includes(status)) {
      return res.status(409).json({ success: false, message: "Razorpay payments are confirmed by Razorpay, not manually" });
    }

    payment.status = status;
    payment.paidAt = status === "Success" ? new Date() : null;
    await payment.save();

    /* Keep the linked order's paymentStatus in sync. Only Refunded may override a paid (Success) order:
       marking a payment Failed must never un-pay an order that a Razorpay payment settled. */
    const orderMap = { Success: "Success", Failed: "Failed", Refunded: "Refunded" };
    if (orderMap[status]) {
      const filter = { _id: payment.order };
      if (status !== "Refunded") filter.paymentStatus = { $ne: "Success" };
      await Order.updateOne(filter, { $set: { paymentStatus: orderMap[status] } });
    }

    res.json({ success: true, message: `Payment marked as ${status}`, data: payment });
  } catch (err) {
    sendError(res, err);
  }
};
router.put("/:id/status", ...adminOnly, updateStatus);
router.patch("/:id/status", ...adminOnly, updateStatus);

module.exports = router;
