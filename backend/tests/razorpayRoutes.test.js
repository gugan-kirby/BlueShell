const request                           = require("supertest");
const app                               = require("../app");
const Product                           = require("../models/Product");
const Order                             = require("../models/Order");
const Payment                           = require("../models/Payment");
const Cart                              = require("../models/Cart");
const WebhookEvent                      = require("../models/WebhookEvent");
const rzp                               = require("../services/razorpay");
const { makeFakeRazorpay, sign }        = require("./fakeRazorpay");
const { createUser, createAdmin, auth } = require("./helpers");

const KEYS = { RAZORPAY_KEY_ID: "rzp_test_abc123", RAZORPAY_KEY_SECRET: "ks_secret", RAZORPAY_WEBHOOK_SECRET: "wh_secret" };
const address = { name: "A", phone: "9876543210", street: "S", city: "C", state: "TN", pincode: "600001" };
const MINUTE  = 60 * 1000;
const GRACE   = 5 * MINUTE;
const { expireUnpaidOrders } = require("../services/orderPayments");

const saved = {};
let fake;
beforeEach(() => {
  for (const k of Object.keys(KEYS)) { saved[k] = process.env[k]; process.env[k] = KEYS[k]; }
  fake = makeFakeRazorpay();
  rzp.setClientForTests(fake);
  jest.spyOn(console, "warn").mockImplementation(() => {});
  jest.spyOn(console, "error").mockImplementation(() => {});
});
afterEach(() => { for (const k of Object.keys(KEYS)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });
afterAll(() => rzp.setClientForTests(null));

const disable = () => { delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET; };

async function placeOrder(session, paymentMethod = "Online") {
  const product = await Product.create({ name: "Mug", category: "Home", price: 300, image: "mug" });
  await request(app).post("/api/cart").set(auth(session.token))
    .send({ userId: String(session.user._id), productId: String(product._id) });
  const res = await request(app).post("/api/orders").set(auth(session.token)).send({ shippingAddress: address, paymentMethod });
  expect(res.status).toBe(201);
  return res.body.data;
}

const createRzpOrder = (session, orderId) =>
  request(app).post("/api/payments/razorpay/order").set(auth(session.token)).send({ orderId });
const verify = (session, body) =>
  request(app).post("/api/payments/razorpay/verify").set(auth(session.token)).send(body);

/* Place an Online order and open its Razorpay order, as the browser would before Checkout */
async function openOrder(session) {
  const order = await placeOrder(session);
  const res = await createRzpOrder(session, order._id);
  expect(res.status).toBe(200);
  return { order, razorpayOrderId: res.body.data.razorpayOrderId, amount: res.body.data.amount };
}

/* What Checkout's handler hands the browser after a successful payment */
function checkoutResult({ order, razorpayOrderId, amount }, overrides = {}) {
  const p = fake.addPayment({ order_id: razorpayOrderId, amount, ...overrides });
  return {
    payment: p,
    body: {
      orderId:             order._id,
      razorpay_order_id:   razorpayOrderId,
      razorpay_payment_id: p.id,
      razorpay_signature:  sign("ks_secret", `${razorpayOrderId}|${p.id}`),
    },
  };
}

describe("GET /api/payments/razorpay/config", () => {
  test("enabled: returns the public key id only", async () => {
    const res = await request(app).get("/api/payments/razorpay/config");
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ success: true, message: "Payment config", data: { enabled: true, keyId: "rzp_test_abc123" } });
    expect(JSON.stringify(res.body)).not.toMatch(/ks_secret|wh_secret/);
  });

  test("disabled: enabled false and no key; /order and /verify are 503", async () => {
    const me = await createUser();
    const order = await placeOrder(me); /* placed while enabled; keys removed afterwards */
    disable();
    const res = await request(app).get("/api/payments/razorpay/config");
    expect(res.body.data).toEqual({ enabled: false, keyId: null });
    expect((await createRzpOrder(me, order._id)).status).toBe(503);
    expect((await verify(me, { orderId: order._id, razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: "ab" })).status).toBe(503);
    expect(fake.orders.create).not.toHaveBeenCalled();
  });

  test("is not swallowed by GET /api/payments/:id", async () => {
    const res = await request(app).get("/api/payments/razorpay/config");
    expect(res.status).toBe(200);
    expect(res.body.message).toBe("Payment config");
  });

  test("COD checkout still works with Razorpay disabled", async () => {
    disable();
    const me = await createUser();
    const order = await placeOrder(me, "COD");
    expect(order.paymentMethod).toBe("COD");
  });
});

describe("POST /api/payments/razorpay/order", () => {
  test("requires sign-in", async () => {
    expect((await request(app).post("/api/payments/razorpay/order").send({ orderId: "64b000000000000000000000" })).status).toBe(401);
  });

  test("a foreign user's order is a 404", async () => {
    const owner = await createUser();
    const order = await placeOrder(owner);
    const me = await createUser();
    expect((await createRzpOrder(me, order._id)).status).toBe(404);
    expect(fake.orders.create).not.toHaveBeenCalled();
  });

  test.each([
    ["malformed", "not-an-id"],
    ["object", { $ne: null }],
    ["missing", undefined],
    ["unknown", "64b000000000000000000000"],
  ])("a %s orderId is a 404", async (_label, orderId) => {
    const me = await createUser();
    expect((await createRzpOrder(me, orderId)).status).toBe(404);
  });

  test("a COD order is a 400", async () => {
    const me = await createUser();
    const order = await placeOrder(me, "COD");
    expect((await createRzpOrder(me, order._id)).status).toBe(400);
  });

  test("an already-paid order is a 409", async () => {
    const me = await createUser();
    const order = await placeOrder(me);
    await Order.updateOne({ _id: order._id }, { paymentStatus: "Success", status: "Confirmed" });
    expect((await createRzpOrder(me, order._id)).status).toBe(409);
  });

  test("past the window but within the grace period: 409 'Payment window has closed', order not cancelled", async () => {
    const me = await createUser();
    const order = await placeOrder(me);
    await Order.updateOne({ _id: order._id }, { paymentExpiresAt: new Date(Date.now() - MINUTE) });
    const res = await createRzpOrder(me, order._id);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Payment window has closed");
    const stored = await Order.findById(order._id);
    expect(stored.status).toBe("Pending");
    expect(stored.paymentStatus).toBe("Pending");
    expect(fake.orders.create).not.toHaveBeenCalled();
  });

  test("past the window and the grace period: 409, and it is cancelled with the cart restored", async () => {
    const me = await createUser();
    const order = await placeOrder(me);
    await Order.updateOne({ _id: order._id }, { paymentExpiresAt: new Date(Date.now() - GRACE - MINUTE) });
    const res = await createRzpOrder(me, order._id);
    expect(res.status).toBe(409);
    const stored = await Order.findById(order._id);
    expect(stored.status).toBe("Cancelled");
    expect(stored.paymentStatus).toBe("Failed");
    expect((await Cart.findOne({ user: String(me.user._id) })).items).toHaveLength(1);
    expect(fake.orders.create).not.toHaveBeenCalled();
  });

  test("creates a Razorpay order for the server-side amount and returns the Checkout options", async () => {
    const me = await createUser();
    const order = await placeOrder(me);
    const res = await createRzpOrder(me, order._id);
    expect(res.status).toBe(200);
    expect(fake.orders.create).toHaveBeenCalledWith({
      amount: order.totalPrice * 100, currency: "INR", receipt: String(order._id), notes: { orderId: String(order._id) },
    });
    const { data } = res.body;
    expect(data).toMatchObject({
      keyId: "rzp_test_abc123", amount: order.totalPrice * 100, currency: "INR", name: "BlueShell",
      prefill: { name: me.user.name, email: me.user.email, contact: address.phone },
    });
    expect(data.razorpayOrderId).toMatch(/^order_test/);
    expect(new Date(data.expiresAt).getTime()).toBe(new Date(order.paymentExpiresAt).getTime());
    expect((await Payment.findOne({ order: order._id })).razorpayOrderId).toBe(data.razorpayOrderId);
    expect(JSON.stringify(res.body)).not.toMatch(/ks_secret|wh_secret/);
  });

  test("a second call reuses the same Razorpay order", async () => {
    const me = await createUser();
    const order = await placeOrder(me);
    const first = await createRzpOrder(me, order._id);
    const second = await createRzpOrder(me, order._id);
    expect(second.status).toBe(200);
    expect(second.body.data.razorpayOrderId).toBe(first.body.data.razorpayOrderId);
    expect(fake.orders.create).toHaveBeenCalledTimes(1);
  });

  test("a gateway error is a generic 500 that leaks nothing", async () => {
    const me = await createUser();
    const order = await placeOrder(me);
    fake.orders.create.mockRejectedValueOnce(new Error("upstream said ks_secret"));
    const res = await createRzpOrder(me, order._id);
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Internal server error");
  });
});

describe("POST /api/payments/razorpay/verify", () => {
  test.each([
    ["missing fields", {}],
    ["object signature", { razorpay_signature: { $ne: null } }],
    ["numeric payment id", { razorpay_payment_id: 12345 }],
    ["empty order id", { razorpay_order_id: "" }],
  ])("%s is a 400", async (_label, patch) => {
    const me = await createUser();
    const opened = await openOrder(me);
    const { body } = checkoutResult(opened);
    const res = await verify(me, patch && Object.keys(patch).length ? { ...body, ...patch } : { orderId: opened.order._id });
    expect(res.status).toBe(400);
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Pending");
  });

  test("a razorpay_order_id other than the stored one is a 400, even with a valid signature for it", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const p = fake.addPayment({ order_id: "order_other", amount: opened.amount });
    const res = await verify(me, {
      orderId: opened.order._id, razorpay_order_id: "order_other", razorpay_payment_id: p.id,
      razorpay_signature: sign("ks_secret", `order_other|${p.id}`),
    });
    expect(res.status).toBe(400);
    expect(fake.payments.fetch).not.toHaveBeenCalled();
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Pending");
  });

  test("before /order was called there is no stored id: 400", async () => {
    const me = await createUser();
    const order = await placeOrder(me);
    const res = await verify(me, { orderId: order._id, razorpay_order_id: "order_1", razorpay_payment_id: "pay_1", razorpay_signature: sign("ks_secret", "order_1|pay_1") });
    expect(res.status).toBe(400);
  });

  test("a bad signature is a 400", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const { body } = checkoutResult(opened);
    const res = await verify(me, { ...body, razorpay_signature: sign("wrong_secret", `${body.razorpay_order_id}|${body.razorpay_payment_id}`) });
    expect(res.status).toBe(400);
    expect(fake.payments.fetch).not.toHaveBeenCalled();
  });

  test("success pays the order; calling it again is 200 with no second update", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const { body, payment: p } = checkoutResult(opened);

    const res = await verify(me, body);
    expect(res.status).toBe(200);
    expect(res.body.success).toBe(true);
    expect(res.body.data).toMatchObject({ _id: opened.order._id, paymentStatus: "Success", status: "Confirmed", paymentExpiresAt: null, razorpayPaymentId: p.id });
    const payment = await Payment.findOne({ order: opened.order._id });
    expect(payment).toMatchObject({ status: "Success", razorpayPaymentId: p.id, method: "upi" });

    const again = await verify(me, body);
    expect(again.status).toBe(200);
    expect(again.body.data.paymentStatus).toBe("Success");
    expect((await Payment.findOne({ order: opened.order._id })).paidAt).toEqual(payment.paidAt);
    expect(fake.refunds).toHaveLength(0);
  });

  test("an amount mismatch is a 400 and the order stays Pending", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const { body } = checkoutResult(opened, { amount: 100 });
    expect((await verify(me, body)).status).toBe(400);
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Pending");
  });

  test("an authorized (not captured) payment is a 202", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const { body } = checkoutResult(opened, { status: "authorized" });
    const res = await verify(me, body);
    expect(res.status).toBe(202);
    expect(res.body).toMatchObject({ success: true, message: "Payment processing" });
    expect(res.body.data.paymentStatus).toBe("Pending");
  });

  test("a payment made at 29:58 and verified at 30:30 is applied, not refunded", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const { body } = checkoutResult(opened);
    await Order.updateOne({ _id: opened.order._id }, { paymentExpiresAt: new Date(Date.now() - 30 * 1000) });
    const res = await verify(me, body);
    expect(res.status).toBe(200);
    expect(res.body.data.paymentStatus).toBe("Success");
    expect(fake.refunds).toHaveLength(0);
  });

  test("a payment that lands after the sweep cancelled the order is a 409 and is refunded", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    await Order.updateOne({ _id: opened.order._id }, { paymentExpiresAt: new Date(Date.now() - GRACE - MINUTE) });
    expect(await expireUnpaidOrders()).toBe(1); /* Razorpay shows no payment yet */
    const { body } = checkoutResult(opened);
    const res = await verify(me, body);
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Order expired; payment refunded");
    expect(fake.refunds).toHaveLength(1);
    const order = await Order.findById(opened.order._id);
    expect(order.status).toBe("Cancelled");
    expect(order.paymentStatus).toBe("Refunded");
  });

  test("a foreign user is a 404", async () => {
    const owner = await createUser();
    const opened = await openOrder(owner);
    const { body } = checkoutResult(opened);
    const me = await createUser();
    expect((await verify(me, body)).status).toBe(404);
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Pending");
  });

  test("requires sign-in", async () => {
    expect((await request(app).post("/api/payments/razorpay/verify").send({})).status).toBe(401);
  });
});

describe("POST /api/payments/razorpay/webhook", () => {
  const hook = (raw, { signature = sign("wh_secret", raw), eventId = "evt_1" } = {}) => {
    const req = request(app).post("/api/payments/razorpay/webhook").set("Content-Type", "application/json");
    if (signature) req.set("x-razorpay-signature", signature);
    if (eventId) req.set("x-razorpay-event-id", eventId);
    return req.send(raw);
  };
  const event = (name, entity) => JSON.stringify({ entity: "event", event: name, payload: { payment: { entity } } });

  test("a missing or bad signature is a 400", async () => {
    const raw = event("payment.captured", { id: "pay_1", order_id: "order_1" });
    expect((await hook(raw, { signature: null })).status).toBe(400);
    expect((await hook(raw, { signature: sign("wrong", raw) })).status).toBe(400);
    expect((await hook(raw, { signature: sign("wh_secret", raw + " ") })).status).toBe(400);
    expect(await WebhookEvent.countDocuments()).toBe(0);
  });

  test("verifies the exact raw bytes (whitespace the JSON parser would drop still counts)", async () => {
    const raw = `{ "entity": "event",   "event": "refund.created", "payload": {} }`;
    expect((await hook(raw)).status).toBe(200);
  });

  test("payment.captured marks the order paid", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const p = fake.addPayment({ order_id: opened.razorpayOrderId, amount: opened.amount });
    const res = await hook(event("payment.captured", p));
    expect(res.status).toBe(200);
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Success");
    expect((await Payment.findOne({ order: opened.order._id })).razorpayPaymentId).toBe(p.id);
    expect(await WebhookEvent.exists({ eventId: "evt_1" })).toBeTruthy();
  });

  test("order.paid marks the order paid", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const p = fake.addPayment({ order_id: opened.razorpayOrderId, amount: opened.amount });
    expect((await hook(event("order.paid", p))).status).toBe(200);
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Success");
  });

  test("decides on the re-fetched payment, not the payload", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const p = fake.addPayment({ order_id: opened.razorpayOrderId, amount: 100 }); /* Razorpay's view: wrong amount */
    const raw = event("payment.captured", { ...p, amount: opened.amount });  /* payload claims the right one */
    expect((await hook(raw)).status).toBe(200);
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Pending");
  });

  test("a replayed event id is a 200 no-op and the handler runs once", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const p = fake.addPayment({ order_id: opened.razorpayOrderId, amount: opened.amount });
    const raw = event("payment.captured", p);
    expect((await hook(raw)).status).toBe(200);
    const replay = await hook(raw);
    expect(replay.status).toBe(200);
    expect(replay.body.message).toBe("Duplicate event");
    expect(fake.payments.fetch).toHaveBeenCalledTimes(1);
    expect(await WebhookEvent.countDocuments()).toBe(1);
  });

  test("payment.failed records the failure reason and keeps the order payable", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const raw = event("payment.failed", { id: "pay_f", order_id: opened.razorpayOrderId, status: "failed", error_description: "Card declined by bank" });
    expect((await hook(raw)).status).toBe(200);
    expect((await Payment.findOne({ order: opened.order._id })).failureReason).toBe("Card declined by bank");
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Pending");
  });

  test("an unknown event is a 200", async () => {
    const res = await hook(JSON.stringify({ event: "refund.processed", payload: {} }));
    expect(res.status).toBe(200);
  });

  test("an unknown Razorpay order is a 200 and is logged", async () => {
    const res = await hook(event("payment.captured", { id: "pay_x", order_id: "order_unknown" }));
    expect(res.status).toBe(200);
    expect(console.warn).toHaveBeenCalledWith(expect.stringContaining("order_unknown"));
    expect(fake.payments.fetch).not.toHaveBeenCalled();
  });

  test("invalid JSON with a valid signature is a 400", async () => {
    expect((await hook("not json")).status).toBe(400);
  });

  test("no webhook secret configured is a 503", async () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    const raw = event("payment.captured", { id: "pay_1", order_id: "order_1" });
    expect((await hook(raw, { signature: sign("wh_secret", raw) })).status).toBe(503);
  });

  test("a handler error is a 500 with no event id stored, and the retry succeeds", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    const p = fake.addPayment({ order_id: opened.razorpayOrderId, amount: opened.amount });
    const raw = event("payment.captured", p);
    fake.payments.fetch.mockRejectedValueOnce(new Error("gateway down"));
    const res = await hook(raw);
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Webhook processing failed");
    expect(await WebhookEvent.countDocuments()).toBe(0);

    expect((await hook(raw)).status).toBe(200);
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Success");
  });

  test("a late payment whose refund fails is a 500 so Razorpay retries; the retry refunds once", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    await Order.updateOne({ _id: opened.order._id }, { status: "Cancelled", paymentStatus: "Failed" });
    const p = fake.addPayment({ order_id: opened.razorpayOrderId, amount: opened.amount });
    const raw = event("payment.captured", p);
    fake.payments.refund.mockRejectedValueOnce(new Error("gateway down"));
    expect((await hook(raw)).status).toBe(500);
    expect(await WebhookEvent.countDocuments()).toBe(0);
    expect((await hook(raw)).status).toBe(200);
    expect(fake.refunds).toHaveLength(1);
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Refunded");
  });
});

describe("verify and webhook racing a refund", () => {
  test("while verify's refund is in flight (and then fails), the webhook answers 500 and stores no event id", async () => {
    const me = await createUser();
    const opened = await openOrder(me);
    await Order.updateOne({ _id: opened.order._id }, { status: "Cancelled", paymentStatus: "Failed" });
    const { body, payment: p } = checkoutResult(opened);
    let release;
    const gate = new Promise((resolve) => { release = resolve; });
    fake.payments.refund.mockImplementationOnce(async () => { await gate; throw new Error("gateway down"); });

    const verifying = verify(me, body).then((r) => r); /* start it; it blocks inside the refund */
    while (!(await Payment.findOne({ order: opened.order._id })).refundedPaymentIds.includes(p.id)) await new Promise((r) => setTimeout(r, 5));

    const raw = JSON.stringify({ event: "payment.captured", payload: { payment: { entity: p } } });
    const sendHook = () => request(app).post("/api/payments/razorpay/webhook").set("Content-Type", "application/json")
      .set("x-razorpay-signature", sign("wh_secret", raw)).set("x-razorpay-event-id", "evt_race").send(raw);
    const hook = await sendHook();
    expect(hook.status).toBe(500);
    expect(await WebhookEvent.countDocuments()).toBe(0);

    release();
    const res = await verifying;
    expect(res.status).toBe(409);
    expect(res.body.message).toBe("Order expired; a refund will be issued");

    /* Razorpay's retry performs the refund */
    expect((await sendHook()).status).toBe(200);
    expect(fake.refunds).toHaveLength(1);
    expect(await WebhookEvent.exists({ eventId: "evt_race" })).toBeTruthy();
  });

  test("the payment that paid the order is never refunded after an admin records it Refunded", async () => {
    const me = await createUser();
    const admin = await createAdmin();
    const opened = await openOrder(me);
    const { body, payment: p } = checkoutResult(opened);
    expect((await verify(me, body)).status).toBe(200);
    const payment = await Payment.findOne({ order: opened.order._id });
    expect((await request(app).put(`/api/payments/${payment._id}/status`).set(auth(admin.token)).send({ status: "Refunded" })).status).toBe(200);

    expect((await verify(me, body)).status).toBe(200);
    for (const [name, id] of [["payment.captured", "evt_a"], ["order.paid", "evt_b"]]) {
      const raw = JSON.stringify({ event: name, payload: { payment: { entity: p } } });
      const res = await request(app).post("/api/payments/razorpay/webhook").set("Content-Type", "application/json")
        .set("x-razorpay-signature", sign("wh_secret", raw)).set("x-razorpay-event-id", id).send(raw);
      expect(res.status).toBe(200);
    }
    expect(fake.payments.refund).not.toHaveBeenCalled();
    expect((await Order.findById(opened.order._id)).paymentStatus).toBe("Refunded");
  });
});

describe("admin payment routes on Razorpay payments", () => {
  async function paymentFor(paymentMethod) {
    const owner = await createUser();
    const order = await placeOrder(owner, paymentMethod);
    return Payment.findOne({ order: order._id });
  }
  const setStatus = (admin, id, status) => request(app).put(`/api/payments/${id}/status`).set(auth(admin.token)).send({ status });

  test.each(["Success", "Pending", "Processing"])("status %s is refused (409)", async (status) => {
    const admin = await createAdmin();
    const payment = await paymentFor("Online");
    await Payment.updateOne({ _id: payment._id }, { status: "Failed" }); /* so Pending is a real change */
    const res = await setStatus(admin, payment._id, status);
    expect(res.status).toBe(409);
    expect((await Payment.findById(payment._id)).status).toBe("Failed");
  });

  test("Failed and Refunded are allowed and only record state", async () => {
    const admin = await createAdmin();
    const payment = await paymentFor("Online");
    expect((await setStatus(admin, payment._id, "Failed")).status).toBe(200);
    expect((await Order.findById(payment.order)).paymentStatus).toBe("Failed");
    expect((await setStatus(admin, payment._id, "Refunded")).status).toBe(200);
    expect(fake.payments.refund).not.toHaveBeenCalled();
  });

  test("verify is refused (409) and the order stays unpaid", async () => {
    const admin = await createAdmin();
    const payment = await paymentFor("Online");
    const res = await request(app).patch(`/api/payments/${payment._id}/verify`).set(auth(admin.token));
    expect(res.status).toBe(409);
    expect((await Payment.findById(payment._id)).status).toBe("Pending");
    expect((await Order.findById(payment.order)).paymentStatus).toBe("Pending");
  });

  test("COD is unaffected: status Success and verify both work", async () => {
    const admin = await createAdmin();
    const payment = await paymentFor("COD");
    expect((await setStatus(admin, payment._id, "Success")).status).toBe(200);
    const second = await paymentFor("COD");
    expect((await request(app).patch(`/api/payments/${second._id}/verify`).set(auth(admin.token))).status).toBe(200);
    expect((await Order.findById(second.order)).paymentStatus).toBe("Success");
  });
});
