/* Every payment state change for Razorpay orders. Each transition is a conditional
   single-document update, so concurrent verify + webhook calls apply at most once. */
const Order   = require("../models/Order");
const Payment = require("../models/Payment");
const rzp     = require("./razorpay");
const { ONLINE_PAYMENT_WINDOW_MS, EXPIRY_GRACE_MS } = require("../config/payments");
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

/* Result: { outcome, order } where outcome is one of
   "paid" | "already_paid" | "processing" | "mismatch" | "refunded" | "refund_pending" | "refund_failed" */
async function markPaid(orderId, rzpPayment) {
  const order   = await Order.findById(orderId);
  const payment = await Payment.findOne({ order: orderId, provider: "razorpay" });
  if (!order || !payment) return { outcome: "mismatch", order };
  if (!paymentMatches(order, payment, rzpPayment)) return { outcome: "mismatch", order };

  /* The payment that won this order is never refunded as "late", whatever paymentStatus says now
     (an admin may have recorded it Refunded or Failed since) */
  if (order.razorpayPaymentId && order.razorpayPaymentId === rzpPayment.id) {
    return { outcome: "already_paid", order };
  }
  if (rzpPayment.status === "authorized") return { outcome: "processing", order };
  if (rzpPayment.status !== "captured") return { outcome: "mismatch", order };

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
  /* Won by this payment, then an admin recorded it Refunded/Failed: still never refunded here */
  if (fresh.razorpayPaymentId === rzpPayment.id && fresh.paymentStatus !== "Success") return { outcome: "already_paid", order: fresh };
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
  if (!claimed) {
    /* Someone else holds the claim. Only a recorded refund is "done"; one still in flight (which may yet
       fail and release the claim) is pending, so a webhook caller answers 500 and Razorpay retries. */
    const current = await Payment.findById(payment._id);
    const done = (current?.refunds || []).some((r) => r.paymentId === rzpPayment.id);
    return { outcome: done ? "refunded" : "refund_pending", order };
  }
  let refundId;
  try {
    refundId = (await rzp.refundPayment(rzpPayment.id)).id;
  } catch (err) {
    /* A timeout or "already refunded" error may hide a refund that went through: ask Razorpay */
    if (!(await isFullyRefunded(rzpPayment.id))) {
      await Payment.updateOne({ _id: payment._id }, { $pull: { refundedPaymentIds: rzpPayment.id } });
      console.error(`Refund failed for payment ${rzpPayment.id}:`, err?.message || err?.error?.description || "unknown error");
      return { outcome: "refund_failed", order };
    }
    refundId = null; /* refunded, but the refund id is unknown */
  }
  await Payment.updateOne(
    { _id: payment._id },
    { $push: { refunds: { paymentId: rzpPayment.id, refundId, at: new Date() } } }
  );
  /* Late payment on an unpaid order: the record now shows the refunded money. A paid (or already
     refunded) record keeps its status and payment id; the refund is in refunds[] either way. */
  await Payment.updateOne(
    { _id: payment._id, status: { $nin: ["Success", "Refunded"] } },
    { $set: { status: "Refunded", refundId } }
  );
  await Payment.updateOne(
    { _id: payment._id, status: "Refunded", razorpayPaymentId: null },
    { $set: { razorpayPaymentId: rzpPayment.id } }
  );
  /* Only an order that can no longer be paid (cancelled/expired/failed: paymentStatus Failed) becomes
     Refunded; a Pending order may still be won by its real payment, and a Success order stays paid */
  await Order.updateOne(
    { _id: order._id, paymentStatus: { $nin: ["Success", "Pending"] } },
    { $set: { paymentStatus: "Refunded" } }
  );
  console.warn(`Refunded payment ${rzpPayment.id} for order ${order._id} (refund ${refundId || "id unknown"})`);
  return { outcome: "refunded", order: await Order.findById(order._id) };
}

/* Does Razorpay show this payment as fully refunded? false when it can't be checked */
async function isFullyRefunded(paymentId) {
  try {
    const p = await rzp.fetchPayment(paymentId);
    return p?.refund_status === "full" || (Number(p?.amount) > 0 && Number(p?.amount_refunded) >= Number(p?.amount));
  } catch {
    return false;
  }
}

/* A failed attempt (card declined, UPI rejected): note why; the order stays payable until it expires */
async function markAttemptFailed(orderId, rzpPayment) {
  const reason = String(rzpPayment?.error_description || "Payment failed").slice(0, 200);
  await Payment.updateOne({ order: orderId, provider: "razorpay", status: "Pending" }, { $set: { failureReason: reason } });
}

/* Only untouched unpaid Online orders expire (never one an admin moved on, never a shipped one) */
const expirableQuery = (cutoff) => ({
  paymentMethod: "Online", paymentStatus: "Pending", status: "Pending", paymentExpiresAt: { $lte: cutoff },
});
const cancelCutoff = (now) => new Date(now.getTime() - EXPIRY_GRACE_MS);

/* Before cancelling, ask Razorpay whether money arrived that we never heard about (lost verify and webhook).
   Returns "paid" (applied now), "wait" (unknown or still authorizing: try next round) or "none". */
async function reconcileWithRazorpay(order) {
  const payment = await Payment.findOne({ order: order._id, provider: "razorpay" });
  if (!payment?.razorpayOrderId) return "none";
  let items;
  try {
    items = (await rzp.fetchOrderPayments(payment.razorpayOrderId))?.items || [];
  } catch (err) {
    console.warn(`Expiry: could not check Razorpay order ${payment.razorpayOrderId}; retrying next round`);
    return "wait";
  }
  for (const p of items.filter((i) => i.status === "captured")) {
    const { outcome } = await markPaid(order._id, p);
    if (outcome === "paid" || outcome === "already_paid") return "paid";
  }
  /* Authorized money is about to be captured (auto-capture): cancelling now would only force a refund */
  if (items.some((i) => i.status === "authorized")) return "wait";
  return "none";
}

/* Cancel one overdue unpaid order (window + grace passed, nothing paid on Razorpay); true if this call cancelled it */
async function expireOrder(order, now) {
  if ((await reconcileWithRazorpay(order)) !== "none") return false;
  const cancelled = await Order.findOneAndUpdate(
    { _id: order._id, ...expirableQuery(cancelCutoff(now)) },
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
  const due = await Order.find(expirableQuery(cancelCutoff(now))).limit(200);
  let count = 0;
  for (const o of due) if (await expireOrder(o, now)) count++;
  return count;
}

/* Lazy check for a single order before a payment endpoint acts on it: cancels only after window + grace */
async function expireIfDue(order, now = new Date()) {
  if (order.paymentExpiresAt && order.paymentExpiresAt <= cancelCutoff(now)) await expireOrder(order, now);
  return Order.findById(order._id);
}

module.exports = {
  markPaid, markAttemptFailed, refundLatePayment, expireUnpaidOrders, expireIfDue, toPaise,
  ONLINE_PAYMENT_WINDOW_MS, EXPIRY_GRACE_MS,
};
