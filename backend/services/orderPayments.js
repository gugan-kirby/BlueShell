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

/* Record the winning payment on the Payment document. Only called once the Order names this
   payment as its winner, so it may overwrite a not-yet-Success record (e.g. a stale refund write). */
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

  /* The winning payment id is written in the same conditional update that flips the order, so the
     Order alone says who won: a concurrent loser never has to guess from the Payment document */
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
    const current = await Payment.findById(payment._id);
    const winner  = fresh.razorpayPaymentId || current.razorpayPaymentId || null;
    if (!winner || winner === rzpPayment.id) {
      /* Paid by this payment, or paid with no winner on record (legacy data): never refund on a guess.
         Backfill the winner where it is still missing. */
      await Order.updateOne({ _id: orderId, paymentStatus: "Success", razorpayPaymentId: null }, { $set: { razorpayPaymentId: rzpPayment.id } });
      await Payment.updateOne({ _id: payment._id, razorpayPaymentId: null }, { $set: { razorpayPaymentId: rzpPayment.id } });
      await recordPaymentSuccess(payment._id, rzpPayment);
      return { outcome: "already_paid", order: await Order.findById(orderId) };
    }
    /* Paid already by a different, known payment: this one is a double charge, refund it */
    return refundLatePayment(fresh, current, rzpPayment);
  }
  /* Order was cancelled (expired or by an admin) before money arrived: give it back */
  return refundLatePayment(fresh, payment, rzpPayment);
}

/* Refund a captured payment that can't be applied: a late payment on a cancelled order, or an extra
   charge on an order another payment already paid. The claim on refundedPaymentIds stops double refunds;
   a failed refund releases the claim so the next webhook retry tries again. Every write that changes
   state is conditional, so a concurrent markPaid is never overwritten. */
async function refundLatePayment(order, payment, rzpPayment) {
  const claimed = await Payment.findOneAndUpdate(
    { _id: payment._id, refundedPaymentIds: { $ne: rzpPayment.id } },
    { $addToSet: { refundedPaymentIds: rzpPayment.id } },
    { new: true }
  );
  if (!claimed) return { outcome: "refunded", order };
  let refund;
  try {
    refund = await rzp.refundPayment(rzpPayment.id);
  } catch (err) {
    await Payment.updateOne({ _id: payment._id }, { $pull: { refundedPaymentIds: rzpPayment.id } });
    console.error(`Refund failed for payment ${rzpPayment.id}:`, err?.message || err?.error?.description || "unknown error");
    return { outcome: "refund_failed", order };
  }
  await Payment.updateOne(
    { _id: payment._id },
    { $push: { refunds: { paymentId: rzpPayment.id, refundId: refund.id, at: new Date() } } }
  );
  /* Late payment on an unpaid order: the record now shows the refunded money. A paid record is left alone. */
  await Payment.updateOne(
    { _id: payment._id, status: { $ne: "Success" } },
    { $set: { status: "Refunded", razorpayPaymentId: rzpPayment.id, refundId: refund.id } }
  );
  /* Only an order that can no longer be paid (cancelled/expired/failed: paymentStatus Failed) becomes
     Refunded; a Pending order may still be won by its real payment, and a Success order stays paid */
  await Order.updateOne(
    { _id: order._id, paymentStatus: { $nin: ["Success", "Pending"] } },
    { $set: { paymentStatus: "Refunded" } }
  );
  console.warn(`Refunded payment ${rzpPayment.id} for order ${order._id} (refund ${refund.id})`);
  return { outcome: "refunded", order: await Order.findById(order._id) };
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
