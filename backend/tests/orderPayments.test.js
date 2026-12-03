const request                           = require("supertest");
const app                               = require("../app");
const Product                           = require("../models/Product");
const Order                             = require("../models/Order");
const Payment                           = require("../models/Payment");
const Cart                              = require("../models/Cart");
const rzp                               = require("../services/razorpay");
const {
  markPaid, markAttemptFailed, refundLatePayment, expireUnpaidOrders, expireIfDue, toPaise,
}                                       = require("../services/orderPayments");
const { makeFakeRazorpay }              = require("./fakeRazorpay");
const { createUser, createAdmin, auth } = require("./helpers");

const address = { name: "A", phone: "9876543210", street: "S", city: "C", state: "TN", pincode: "600001" };
const MINUTE  = 60 * 1000;

let fake;
beforeEach(() => { fake = makeFakeRazorpay(); rzp.setClientForTests(fake); });
afterAll(() => rzp.setClientForTests(null));
/* Refund logs are expected in several cases; keep the test output readable */
beforeEach(() => { jest.spyOn(console, "warn").mockImplementation(() => {}); jest.spyOn(console, "error").mockImplementation(() => {}); });

let rzpOrderSeq = 0;

/* Place an order through the API; Online orders get a stored Razorpay order id like /razorpay/order would set */
async function placeOrder(session, paymentMethod = "Online", { price = 300, quantity = 1 } = {}) {
  const product = await Product.create({ name: "Mug", category: "Home", price, image: "mug" });
  await request(app).post("/api/cart").set(auth(session.token))
    .send({ userId: String(session.user._id), productId: String(product._id), quantity });
  const res = await request(app).post("/api/orders").set(auth(session.token)).send({ shippingAddress: address, paymentMethod });
  expect(res.status).toBe(201);
  const order = await Order.findById(res.body.data._id);
  const razorpayOrderId = `order_x${++rzpOrderSeq}`;
  if (paymentMethod === "Online") await Payment.updateOne({ order: order._id }, { $set: { razorpayOrderId } });
  return { order, razorpayOrderId, product };
}

/* A captured payment Razorpay "knows" about, matching the order unless overridden */
const capturedFor = ({ order, razorpayOrderId }, overrides = {}) =>
  fake.addPayment({ order_id: razorpayOrderId, amount: toPaise(order.totalPrice), ...overrides });

const paymentOf = (order) => Payment.findOne({ order: order._id });

describe("toPaise", () => {
  test.each([
    [1299, 129900],
    [1299.5, 129950],
    [0.1 + 0.2, 30],
    ["499", 49900],
    [19.99, 1999],
  ])("%p rupees is %p paise", (rupees, paise) => expect(toPaise(rupees)).toBe(paise));
});

describe("markPaid", () => {
  test("a captured payment with the right amount pays the order", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const p = capturedFor(placed, { method: "card" });

    const { outcome, order } = await markPaid(placed.order._id, p);
    expect(outcome).toBe("paid");
    expect(order.paymentStatus).toBe("Success");
    expect(order.status).toBe("Confirmed");
    expect(order.paymentExpiresAt).toBeNull();
    expect(order.razorpayPaymentId).toBe(p.id);

    const payment = await paymentOf(placed.order);
    expect(payment.status).toBe("Success");
    expect(payment.razorpayPaymentId).toBe(p.id);
    expect(payment.method).toBe("card");
    expect(payment.paidAt).toBeInstanceOf(Date);
  });

  test("handles fractional rupee totals (1299.5 is 129950 paise)", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    await Order.updateOne({ _id: placed.order._id }, { totalPrice: 1299.5 });
    placed.order.totalPrice = 1299.5;
    const p = capturedFor(placed);
    expect(p.amount).toBe(129950);
    expect((await markPaid(placed.order._id, p)).outcome).toBe("paid");
  });

  test("the same payment again is already_paid with no second update", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const p = capturedFor(placed);
    await markPaid(placed.order._id, p);
    const paidAt = (await paymentOf(placed.order)).paidAt;

    expect((await markPaid(placed.order._id, p)).outcome).toBe("already_paid");
    expect((await paymentOf(placed.order)).paidAt).toEqual(paidAt);
    expect(fake.refunds).toHaveLength(0);
  });

  test("concurrent calls with the same payment pay once and never refund it", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const p = capturedFor(placed);
    const results = await Promise.all([1, 2, 3, 4].map(() => markPaid(placed.order._id, p)));
    expect(results.map((r) => r.outcome).sort()).toEqual(["already_paid", "already_paid", "already_paid", "paid"]);
    expect(fake.refunds).toHaveLength(0);
    expect((await paymentOf(placed.order)).status).toBe("Success");
  });

  test("a second call that lands between the winner's Order and Payment writes is already_paid, not refunded", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const p = capturedFor(placed);
    /* Hold the winner just before it writes the Payment document */
    const realUpdateOne = Payment.updateOne.bind(Payment);
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    jest.spyOn(Payment, "updateOne").mockImplementationOnce(async (...args) => { await gate; return realUpdateOne(...args); });

    const winner = markPaid(placed.order._id, p);
    while ((await Order.findById(placed.order._id)).paymentStatus !== "Success") await new Promise((r) => setTimeout(r, 5));
    expect((await markPaid(placed.order._id, p)).outcome).toBe("already_paid");
    release();
    expect((await winner).outcome).toBe("paid");

    expect(fake.refunds).toHaveLength(0);
    const payment = await paymentOf(placed.order);
    expect(payment.status).toBe("Success");
    expect(payment.razorpayPaymentId).toBe(p.id);
  });

  test.each([
    ["wrong amount", (placed) => ({ amount: toPaise(placed.order.totalPrice) - 100 })],
    ["wrong currency", () => ({ currency: "USD" })],
    ["wrong Razorpay order id", () => ({ order_id: "order_someone_else" })],
    ["failed status", () => ({ status: "failed" })],
  ])("%s is a mismatch and the order stays Pending", async (_label, override) => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const p = capturedFor(placed, override(placed));
    expect((await markPaid(placed.order._id, p)).outcome).toBe("mismatch");
    expect((await Order.findById(placed.order._id)).paymentStatus).toBe("Pending");
    expect((await paymentOf(placed.order)).status).toBe("Pending");
  });

  test("a missing payment entity is a mismatch", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    expect((await markPaid(placed.order._id, null)).outcome).toBe("mismatch");
  });

  test("an authorized (not yet captured) payment is processing", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const p = capturedFor(placed, { status: "authorized" });
    expect((await markPaid(placed.order._id, p)).outcome).toBe("processing");
    expect((await Order.findById(placed.order._id)).paymentStatus).toBe("Pending");
  });

  test("a second, different captured payment on a paid order is refunded", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const first = capturedFor(placed);
    const second = capturedFor(placed);
    await markPaid(placed.order._id, first);

    const { outcome, order } = await markPaid(placed.order._id, second);
    expect(outcome).toBe("refunded");
    expect(fake.refunds).toHaveLength(1);
    expect(fake.refunds[0].payment_id).toBe(second.id);
    expect(order.paymentStatus).toBe("Success");
    expect(order.razorpayPaymentId).toBe(first.id);
    const payment = await paymentOf(placed.order);
    expect(payment.status).toBe("Success");
    expect(payment.razorpayPaymentId).toBe(first.id);
    expect(payment.refundId).toBeNull();
    expect(payment.refunds.map((r) => [r.paymentId, r.refundId])).toEqual([[second.id, fake.refunds[0].id]]);
    expect(payment.refunds[0].at).toBeInstanceOf(Date);
  });

  test("an order paid with no winner id on record is already_paid, never refunded, and the id is backfilled", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    /* e.g. a legacy record: paid, but neither the Order nor the Payment names the Razorpay payment */
    await Order.updateOne({ _id: placed.order._id }, { $set: { paymentStatus: "Success", status: "Confirmed" }, $unset: { razorpayPaymentId: 1 } });
    await Payment.updateOne({ order: placed.order._id }, { $set: { status: "Success", paidAt: new Date() } });
    const p = capturedFor(placed);

    const { outcome, order } = await markPaid(placed.order._id, p);
    expect(outcome).toBe("already_paid");
    expect(fake.refunds).toHaveLength(0);
    expect(order.razorpayPaymentId).toBe(p.id);
    const payment = await paymentOf(placed.order);
    expect(payment.status).toBe("Success");
    expect(payment.razorpayPaymentId).toBe(p.id);
    expect(payment.refundedPaymentIds).toEqual([]);
  });

  test("a winner recorded only on the Payment is honoured: the same payment is already_paid, another is refunded", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const a = capturedFor(placed);
    const b = capturedFor(placed);
    await Order.updateOne({ _id: placed.order._id }, { paymentStatus: "Success", status: "Confirmed", razorpayPaymentId: null });
    await Payment.updateOne({ order: placed.order._id }, { status: "Success", razorpayPaymentId: a.id });

    expect((await markPaid(placed.order._id, a)).outcome).toBe("already_paid");
    expect(fake.refunds).toHaveLength(0);
    expect((await Order.findById(placed.order._id)).razorpayPaymentId).toBe(a.id);
    expect((await markPaid(placed.order._id, b)).outcome).toBe("refunded");
    expect(fake.refunds.map((r) => r.payment_id)).toEqual([b.id]);
    expect((await paymentOf(placed.order)).razorpayPaymentId).toBe(a.id);
  });

  test("a stale refund racing the winning markPaid never un-pays the order", async () => {
    for (let round = 0; round < 5; round++) {
      fake.refunds.length = 0;
      const me = await createUser();
      const placed = await placeOrder(me);
      const a = capturedFor(placed);
      const b = capturedFor(placed);
      /* Stale snapshots taken while the order was still unpaid */
      const staleOrder = await Order.findById(placed.order._id);
      const stalePayment = await paymentOf(placed.order);

      const [result] = await Promise.all([
        markPaid(placed.order._id, a),
        refundLatePayment(staleOrder, stalePayment, b),
      ]);
      expect(result.outcome).toBe("paid");

      const order = await Order.findById(placed.order._id);
      expect(order.paymentStatus).toBe("Success");
      expect(order.razorpayPaymentId).toBe(a.id);
      const payment = await paymentOf(placed.order);
      expect(payment.status).toBe("Success");
      expect(payment.razorpayPaymentId).toBe(a.id);
      expect(fake.refunds.map((r) => r.payment_id)).toEqual([b.id]);
      expect(payment.refunds.map((r) => r.paymentId)).toEqual([b.id]);
    }
  });

  test("a stale refund that lands after the payment record is written leaves it Success", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    const a = capturedFor(placed);
    const b = capturedFor(placed);
    const staleOrder = await Order.findById(placed.order._id);
    const stalePayment = await paymentOf(placed.order);
    expect((await markPaid(placed.order._id, a)).outcome).toBe("paid");

    await refundLatePayment(staleOrder, stalePayment, b);
    const payment = await paymentOf(placed.order);
    expect(payment.status).toBe("Success");
    expect(payment.razorpayPaymentId).toBe(a.id);
    expect((await Order.findById(placed.order._id)).paymentStatus).toBe("Success");
  });

  test("a payment that lands after the order was cancelled is refunded", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    expect((await request(app).patch(`/api/orders/${placed.order._id}/cancel`).set(auth(me.token))).status).toBe(200);
    const p = capturedFor(placed);

    const { outcome, order } = await markPaid(placed.order._id, p);
    expect(outcome).toBe("refunded");
    expect(order.paymentStatus).toBe("Refunded");
    expect(order.status).toBe("Cancelled");
    const payment = await paymentOf(placed.order);
    expect(payment.status).toBe("Refunded");
    expect(payment.razorpayPaymentId).toBe(p.id);
    expect(payment.refundId).toBe(fake.refunds[0].id);
    expect(payment.refunds.map((r) => r.paymentId)).toEqual([p.id]);
  });

  test("the same late payment twice is refunded exactly once", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    await Order.updateOne({ _id: placed.order._id }, { status: "Cancelled", paymentStatus: "Failed" });
    const p = capturedFor(placed);
    expect((await markPaid(placed.order._id, p)).outcome).toBe("refunded");
    expect((await markPaid(placed.order._id, p)).outcome).toBe("refunded");
    await Promise.all([markPaid(placed.order._id, p), markPaid(placed.order._id, p)]);
    expect(fake.refunds).toHaveLength(1);
  });

  test("a failed refund releases its claim, and a retry refunds once", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    await Order.updateOne({ _id: placed.order._id }, { status: "Cancelled", paymentStatus: "Failed" });
    const p = capturedFor(placed);
    fake.payments.refund.mockRejectedValueOnce(Object.assign(new Error("gateway down"), { statusCode: 502 }));

    expect((await markPaid(placed.order._id, p)).outcome).toBe("refund_failed");
    expect((await paymentOf(placed.order)).refundedPaymentIds).toEqual([]);
    expect((await Order.findById(placed.order._id)).paymentStatus).toBe("Failed");

    expect((await markPaid(placed.order._id, p)).outcome).toBe("refunded");
    expect(fake.refunds).toHaveLength(1);
    expect((await paymentOf(placed.order)).status).toBe("Refunded");
  });

  test("a COD order is never paid through Razorpay", async () => {
    const me = await createUser();
    const placed = await placeOrder(me, "COD");
    const p = fake.addPayment({ order_id: undefined, amount: toPaise(placed.order.totalPrice) });
    expect((await markPaid(placed.order._id, p)).outcome).toBe("mismatch");
    expect((await Order.findById(placed.order._id)).paymentStatus).toBe("Pending");
  });
});

describe("markAttemptFailed", () => {
  test("records the reason while Pending", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    await markAttemptFailed(placed.order._id, { error_description: "Card declined" });
    const payment = await paymentOf(placed.order);
    expect(payment.failureReason).toBe("Card declined");
    expect(payment.status).toBe("Pending");
    expect((await Order.findById(placed.order._id)).paymentStatus).toBe("Pending");
  });

  test("defaults the reason and caps its length", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    await markAttemptFailed(placed.order._id, {});
    expect((await paymentOf(placed.order)).failureReason).toBe("Payment failed");
    await markAttemptFailed(placed.order._id, { error_description: "x".repeat(500) });
    expect((await paymentOf(placed.order)).failureReason).toHaveLength(200);
  });

  test("does nothing once the order is paid", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    await markPaid(placed.order._id, capturedFor(placed));
    await markAttemptFailed(placed.order._id, { error_description: "late failure" });
    const payment = await paymentOf(placed.order);
    expect(payment.status).toBe("Success");
    expect(payment.failureReason).toBeNull();
  });
});

describe("expireUnpaidOrders", () => {
  test("cancels overdue unpaid Online orders and restores their items to the cart", async () => {
    const me = await createUser();
    const placed = await placeOrder(me, "Online", { quantity: 2 });
    expect(await Cart.findOne({ user: String(me.user._id) })).toBeNull();

    expect(await expireUnpaidOrders(new Date(Date.now() + 31 * MINUTE))).toBe(1);

    const order = await Order.findById(placed.order._id);
    expect(order.status).toBe("Cancelled");
    expect(order.paymentStatus).toBe("Failed");
    expect(order.cancelledAt).toBeInstanceOf(Date);
    const payment = await paymentOf(placed.order);
    expect(payment.status).toBe("Failed");
    expect(payment.failureReason).toBe("Payment window expired");
    const cart = await Cart.findOne({ user: String(me.user._id) });
    expect(cart.items.map((i) => [String(i.product), i.quantity, i.price])).toEqual([[String(placed.product._id), 2, 300]]);
  });

  test("leaves paid, COD and not-yet-due orders alone; a second sweep does nothing", async () => {
    const me = await createUser();
    const paid = await placeOrder(me);
    await markPaid(paid.order._id, capturedFor(paid));
    const cod = await placeOrder(me, "COD");
    const notDue = await placeOrder(me);
    const due = await placeOrder(me);
    const now = new Date(Date.now() + 31 * MINUTE);
    await Order.updateOne({ _id: notDue.order._id }, { paymentExpiresAt: new Date(now.getTime() + 10 * MINUTE) });

    expect(await expireUnpaidOrders(now)).toBe(1);
    expect((await Order.findById(due.order._id)).status).toBe("Cancelled");
    expect((await Order.findById(paid.order._id)).status).toBe("Confirmed");
    expect((await Order.findById(cod.order._id)).status).toBe("Pending");
    expect((await Order.findById(notDue.order._id)).status).toBe("Pending");
    expect((await paymentOf(notDue.order)).status).toBe("Pending");
    expect(await expireUnpaidOrders(now)).toBe(0);
  });

  test("nothing expires before the 30-minute window ends", async () => {
    const me = await createUser();
    await placeOrder(me);
    expect(await expireUnpaidOrders(new Date(Date.now() + 29 * MINUTE))).toBe(0);
  });

  test("racing a payment: either it is paid, or it is cancelled and the payment refunded", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    await Order.updateOne({ _id: placed.order._id }, { paymentExpiresAt: new Date(Date.now() - MINUTE) });
    const p = capturedFor(placed);
    const [{ outcome }] = await Promise.all([markPaid(placed.order._id, p), expireUnpaidOrders()]);
    const order = await Order.findById(placed.order._id);
    if (outcome === "paid") {
      expect(order.paymentStatus).toBe("Success");
      expect(fake.refunds).toHaveLength(0);
    } else {
      expect(outcome).toBe("refunded");
      expect(order.status).toBe("Cancelled");
      expect(fake.refunds).toHaveLength(1);
    }
  });
});

describe("expireIfDue", () => {
  test("returns the order unchanged when not due", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    expect((await expireIfDue(placed.order)).status).toBe("Pending");
  });

  test("cancels a due order and returns the fresh copy", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    await Order.updateOne({ _id: placed.order._id }, { paymentExpiresAt: new Date(Date.now() - MINUTE) });
    const fresh = await expireIfDue(await Order.findById(placed.order._id));
    expect(fresh.status).toBe("Cancelled");
    expect(fresh.paymentStatus).toBe("Failed");
  });
});

describe("cancel races with a payment", () => {
  /* Simulate a payment confirmed between the cancel handler's read and its write */
  function payDuringRead(orderId) {
    const realFindById = Order.findById.bind(Order);
    jest.spyOn(Order, "findById").mockImplementationOnce(async (id) => {
      const doc = await realFindById(id);
      await Order.updateOne({ _id: orderId }, { paymentStatus: "Success", status: "Confirmed" });
      return doc;
    });
  }

  test("an owner cancel does not overwrite a payment confirmed meanwhile", async () => {
    const me = await createUser();
    const placed = await placeOrder(me);
    payDuringRead(placed.order._id);
    expect((await request(app).patch(`/api/orders/${placed.order._id}/cancel`).set(auth(me.token))).status).toBe(409);
    const order = await Order.findById(placed.order._id);
    expect(order.paymentStatus).toBe("Success");
    expect(order.status).toBe("Confirmed");
  });

  test("an admin status change does not overwrite a payment confirmed meanwhile", async () => {
    const me = await createUser();
    const admin = await createAdmin();
    const placed = await placeOrder(me);
    payDuringRead(placed.order._id);
    const res = await request(app).patch(`/api/orders/${placed.order._id}/status`).set(auth(admin.token)).send({ status: "Cancelled" });
    expect(res.status).toBe(409);
    expect((await Order.findById(placed.order._id)).paymentStatus).toBe("Success");
  });
});
