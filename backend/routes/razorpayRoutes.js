const express      = require("express");
const Order        = require("../models/Order");
const Payment      = require("../models/Payment");
const User         = require("../models/User");
const WebhookEvent = require("../models/WebhookEvent");
const config       = require("../config/env");
const rzp          = require("../services/razorpay");
const { markPaid, markAttemptFailed, expireIfDue, toPaise } = require("../services/orderPayments");
const { authenticate } = require("../middleware/auth");
const { canAccess }    = require("../middleware/owner");
const { isObjectId }   = require("../utils/ids");
const { sendError }    = require("../utils/http");

/* router: mounted at /api/payments/razorpay (JSON body).
   webhookRouter: mounted at /api/payments/razorpay/webhook with a raw body, before express.json() (see app.js). */
const router        = express.Router();
const webhookRouter = express.Router();
const fail = (res, status, message) => res.status(status).json({ success: false, message });

/* Owner's (or admin's) order, or null (404 for foreign / malformed, like the rest of the API) */
async function ownOnlineOrder(req) {
  const { orderId } = req.body || {};
  if (typeof orderId !== "string" || !isObjectId(orderId)) return null;
  const order = await Order.findById(orderId);
  if (!order || !canAccess(req.user, order.user)) return null;
  return order;
}

/* ══════════════════════════════════════════════════════════
   GET /config — public: is online payment available, and the public key id
══════════════════════════════════════════════════════════ */
router.get("/config", (req, res) => {
  const { enabled, keyId } = config.razorpay;
  res.json({ success: true, message: "Payment config", data: { enabled, keyId: enabled ? keyId : null } });
});

/* ══════════════════════════════════════════════════════════
   POST /order — create (or reuse) the Razorpay order for one of the caller's unpaid Online orders
   Body: { orderId }
══════════════════════════════════════════════════════════ */
router.post("/order", authenticate, async (req, res) => {
  try {
    if (!config.razorpay.enabled) return fail(res, 503, "Online payment is not available");
    let order = await ownOnlineOrder(req);
    if (!order) return fail(res, 404, "Order not found");
    if (order.paymentMethod !== "Online") return fail(res, 400, "This order is not an online payment order");
    order = await expireIfDue(order); /* cancels only once the window and its grace period have passed */
    if (order.status === "Cancelled") return fail(res, 409, "This order has expired or was cancelled");
    if (order.paymentStatus !== "Pending") return fail(res, 409, "This order is already paid");
    /* No new popup after the window; the order itself waits out the grace period for in-flight payments */
    if (order.paymentExpiresAt && order.paymentExpiresAt <= new Date()) return fail(res, 409, "Payment window has closed");

    const payment = await Payment.findOne({ order: order._id, provider: "razorpay" });
    if (!payment) return fail(res, 409, "Payment record missing; contact support");
    const amount = toPaise(order.totalPrice);

    if (!payment.razorpayOrderId) {
      const created = await rzp.createOrder({ amountPaise: amount, receipt: String(order._id), notes: { orderId: String(order._id) } });
      /* Conditional set: if two tabs race, keep the first id and use it */
      await Payment.updateOne({ _id: payment._id, razorpayOrderId: { $exists: false } }, { $set: { razorpayOrderId: created.id } });
    }
    const fresh = await Payment.findById(payment._id);
    const user  = await User.findById(order.user).select("name email phone");

    res.json({ success: true, message: "Razorpay order ready", data: {
      keyId:           config.razorpay.keyId,
      razorpayOrderId: fresh.razorpayOrderId,
      amount,
      currency:        "INR",
      name:            "BlueShell",
      prefill:         { name: user?.name || "", email: user?.email || "", contact: order.shippingAddress?.phone || user?.phone || "" },
      expiresAt:       order.paymentExpiresAt,
    } });
  } catch (err) {
    sendError(res, err);
  }
});

/* ══════════════════════════════════════════════════════════
   POST /verify — confirm a Checkout payment: stored-order-id match, signature, then fetch from Razorpay
   Body: { orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature }
══════════════════════════════════════════════════════════ */
router.post("/verify", authenticate, async (req, res) => {
  try {
    if (!config.razorpay.enabled) return fail(res, 503, "Online payment is not available");
    const { razorpay_order_id: rOrder, razorpay_payment_id: rPay, razorpay_signature: sig } = req.body || {};
    if (![rOrder, rPay, sig].every((v) => typeof v === "string" && v.length > 0 && v.length <= 200)) {
      return fail(res, 400, "Missing payment details");
    }
    const order = await ownOnlineOrder(req);
    if (!order || order.paymentMethod !== "Online") return fail(res, 404, "Order not found");
    const payment = await Payment.findOne({ order: order._id, provider: "razorpay" });
    if (!payment?.razorpayOrderId || payment.razorpayOrderId !== rOrder) return fail(res, 400, "Payment does not belong to this order");
    if (!rzp.verifyPaymentSignature({ orderId: payment.razorpayOrderId, paymentId: rPay, signature: sig })) {
      return fail(res, 400, "Payment verification failed");
    }

    /* No expiry check here: a payment captured at the deadline must still apply. markPaid's conditional
       update refunds it only if the order was really cancelled (sweep after the grace period, or admin). */
    const rzpPayment = await rzp.fetchPayment(rPay);
    const { outcome, order: result } = await markPaid(order._id, rzpPayment);

    if (outcome === "paid" || outcome === "already_paid") return res.json({ success: true, message: "Payment successful", data: result });
    if (outcome === "processing") return res.status(202).json({ success: true, message: "Payment processing", data: result });
    if (outcome === "refunded") return fail(res, 409, "Order expired; payment refunded");
    if (outcome === "refund_failed" || outcome === "refund_pending") return fail(res, 409, "Order expired; a refund will be issued");
    console.warn(`Verify: Razorpay payment ${rPay} does not match order ${order._id}`);
    return fail(res, 400, "Payment could not be verified");
  } catch (err) {
    sendError(res, err);
  }
});

/* ══════════════════════════════════════════════════════════
   POST /webhook — Razorpay server-to-server events, authenticated by HMAC of the raw body.
   Handled: payment.captured, order.paid (mark paid), payment.failed (record reason). Others: 200 no-op.
   A 500 makes Razorpay retry; the event id is stored only after handling succeeds.
══════════════════════════════════════════════════════════ */
webhookRouter.post("/", async (req, res) => {
  if (!config.razorpay.webhookSecret) return fail(res, 503, "Webhook not configured");
  if (!rzp.verifyWebhookSignature(req.body, req.get("x-razorpay-signature"))) return fail(res, 400, "Invalid signature");

  const eventId = req.get("x-razorpay-event-id");
  let body;
  try { body = JSON.parse(req.body.toString("utf8")); } catch { return fail(res, 400, "Invalid JSON"); }

  try {
    if (eventId && await WebhookEvent.exists({ eventId })) return res.json({ success: true, message: "Duplicate event" });

    const entity = body?.payload?.payment?.entity;
    if (["payment.captured", "order.paid", "payment.failed"].includes(body?.event) && typeof entity?.order_id === "string") {
      const payment = await Payment.findOne({ razorpayOrderId: entity.order_id, provider: "razorpay" });
      if (!payment) {
        console.warn(`Webhook ${body.event} for unknown Razorpay order ${entity.order_id}`);
      } else if (body.event === "payment.failed") {
        await markAttemptFailed(payment.order, entity);
      } else {
        /* Re-fetch so the decision rests on Razorpay's current view, not only the event payload */
        const { outcome } = await markPaid(payment.order, await rzp.fetchPayment(String(entity.id)));
        /* A refund not yet confirmed must be retried: answer 500 so Razorpay redelivers */
        if (outcome === "refund_failed" || outcome === "refund_pending") throw new Error(`refund not confirmed for ${entity.id}`);
        if (outcome === "mismatch") console.warn(`Webhook ${body.event}: payment ${entity.id} does not match order ${payment.order}`);
      }
    }
    if (eventId) {
      await WebhookEvent.create({ eventId, event: String(body?.event || "unknown") })
        .catch((e) => { if (e.code !== 11000) throw e; });
    }
    res.json({ success: true, message: "Processed" });
  } catch (err) {
    console.error("Webhook handling failed:", err.message);
    res.status(500).json({ success: false, message: "Webhook processing failed" }); /* Razorpay retries */
  }
});

module.exports = { router, webhookRouter };
