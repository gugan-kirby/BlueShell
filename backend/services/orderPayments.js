/* Every payment state change for Razorpay orders. Each transition is a conditional
   single-document update, so concurrent verify + webhook calls apply at most once. */
const Order   = require("../models/Order");
const Payment = require("../models/Payment");
const rzp     = require("./razorpay");
const { ONLINE_PAYMENT_WINDOW_MS } = require("../config/payments");
const { restoreOrderItemsToCart }  = require("../utils/cart");

/* Rupees (integer or fractional, e.g. 1299.5) to integer paise */
const toPaise = (rupees) => Math.round(Number(rupees) * 100);

/* Does this Razorpay payment fully pay this order (stored rzp order id, amount, currency)? */
function paymentMatches(order, payment, rzpPayment) {
  return Boolean(rzpPayment)
    && rzpPayment.order_id === payment.razorpayOrderId
    && rzpPayment.currency === "INR"
    && Number(rzpPayment.amount) === toPaise(order.totalPrice);
}

/* Record the winning payment on the Payment document. Idempotent: never rewrites a Success. */
async function recordPaymentSuccess(paymentDocId, rzpPayment) {
  await Payment.updateOne(
    { _id: paymentDocId, status: { $ne: "Success" } },
    { $set: { status: "Success", razorpayPaymentId: rzpPayment.id, method: rzpPayment.method || null, paidAt: new Date(), failureReason: null } }
  );
}

/* Result: { outcome: "paid" | "already_paid" | "processing" | "mismatch" | "refunded" | "refund_failed", order } */
async function markPaid(orderId, rzpPayment) {
  const order   = await Order.findById(orderId);
  const payment = await Payment.findOne({ order: orderId, provider: "razorpay" });
  if (!order || !payment) return { outcome: "mismatch", order };
  if (!paymentMatches(order, payment, rzpPayment)) return { outcome: "mismatch", order };
  if (rzpPayment.status === "authorized") return { outcome: "processing", order };
  if (rzpPayment.status !== "captured") return { outcome: "mismatch", order };

  if (order.paymentStatus === "Success" && order.razorpayPaymentId === rzpPayment.id) {
    return { outcome: "already_paid", order };
  }

  /* The winning payment id goes into the same atomic update, so a concurrent loser can
     tell "paid by this same payment" from "paid by another payment" without a race */
  const paid = await Order.findOneAndUpdate(
    { _id: orderId, paymentStatus: "Pending", status: { $ne: "Cancelled" } },
    { $set: { paymentStatus: "Success", status: "Confirmed", paymentExpiresAt: null, razorpayPaymentId: rzpPayment.id } },
    { new: true }
  );
  if (paid) {
    await recordPaymentSuccess(payment._id, rzpPayment);
    return { outcome: "paid", order: paid };
  }

  const fresh = await Order.findById(orderId);
  if (fresh.paymentStatus === "Success") {
    if (fresh.razorpayPaymentId === rzpPayment.id) {
      await recordPaymentSuccess(payment._id, rzpPayment); /* repairs a Payment left behind by a crash */
      return { outcome: "already_paid", order: fresh };
    }
    /* Paid already by a different payment id: a double charge, refund it */
    return refundLatePayment(fresh, await Payment.findById(payment._id), rzpPayment);
  }
  /* Order was cancelled (expired or by an admin) before money arrived: give it back */
  return refundLatePayment(fresh, payment, rzpPayment);
}

/* Refund a captured payment that can't be applied. The claim on refundedPaymentIds stops double refunds;
   a failed refund releases the claim so the next webhook retry tries again. */
async function refundLatePayment(order, payment, rzpPayment) {
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, refundedPaymentIds: { $ne: rzpPayment.id } },
    { $addToSet: { refundedPaymentIds: rzpPayment.id } },
    { new: true }
  );
  if (!claimed) return { outcome: "refunded", order };
  try {
    const refund = await rzp.refundPayment(rzpPayment.id);
    const set = { refundId: refund.id };
    if (payment.status !== "Success") Object.assign(set, { status: "Refunded", razorpayPaymentId: rzpPayment.id });
    await Payment.updateOne({ _id: payment._id }, { $set: set });
    if (order.paymentStatus !== "Success") await Order.updateOne({ _id: order._id }, { $set: { paymentStatus: "Refunded" } });
    console.warn(`Refunded late payment ${rzpPayment.id} for order ${order._id} (refund ${refund.id})`);
    return { outcome: "refunded", order: await Order.findById(order._id) };
  } catch (err) {
    await Payment.updateOne({ _id: payment._id }, { $pull: { refundedPaymentIds: rzpPayment.id } });
    console.error(`Refund failed for payment ${rzpPayment.id}:`, err?.message || err?.error?.description || "unknown error");
    return { outcome: "refund_failed", order };
  }
}

/* A failed attempt (card declined, UPI rejected): note why; the order stays payable until it expires */
async function markAttemptFailed(orderId, rzpPayment) {
  const reason = String(rzpPayment?.error_description || "Payment failed").slice(0, 200);
  await Payment.updateOne({ order: orderId, provider: "razorpay", status: "Pending" }, { $set: { failureReason: reason } });
}

/* Cancel one overdue unpaid order; returns true if this call cancelled it */
async function expireOrder(order, now) {
  const cancelled = await Order.findOneAndUpdate(
    { _id: order._id, paymentMethod: "Online", paymentStatus: "Pending", status: { $ne: "Cancelled" }, paymentExpiresAt: { $lte: now } },
    { $set: { status: "Cancelled", cancelledAt: now, paymentStatus: "Failed" } },
    { new: true }
  );
  if (!cancelled) return false;
  await Payment.updateMany(
    { order: order._id, status: "Pending" },
    { $set: { status: "Failed", failureReason: "Payment window expired" } }
  );
  await restoreOrderItemsToCart(cancelled);
  return true;
}

async function expireUnpaidOrders(now = new Date()) {
  const due = await Order.find({ paymentMethod: "Online", paymentStatus: "Pending", status: { $ne: "Cancelled" }, paymentExpiresAt: { $lte: now } }).limit(200);
  let count = 0;
  for (const o of due) if (await expireOrder(o, now)) count++;
  return count;
}

/* Lazy check for a single order before payment endpoints act on it */
async function expireIfDue(order, now = new Date()) {
  if (order.paymentExpiresAt && order.paymentExpiresAt <= now) await expireOrder(order, now);
  return Order.findById(order._id);
}

module.exports = { markPaid, markAttemptFailed, refundLatePayment, expireUnpaidOrders, expireIfDue, toPaise, ONLINE_PAYMENT_WINDOW_MS };
