const request                           = require("supertest");
const app                               = require("../app");
const Product                           = require("../models/Product");
const Order                             = require("../models/Order");
const Payment                           = require("../models/Payment");
const Cart                              = require("../models/Cart");
const { createUser, createAdmin, auth } = require("./helpers");
const { useFakeRazorpay }               = require("./fakeRazorpay");

const address = { name: "A", phone: "9876543210", street: "S", city: "C", state: "TN", pincode: "600001" };
const MINUTE  = 60 * 1000;

useFakeRazorpay(); /* Online orders need Razorpay configured; never a real client */

async function fillCart(session) {
  const product = await Product.create({ name: "Mug", category: "Home", price: 300, image: "mug" });
  await request(app).post("/api/cart").set(auth(session.token))
    .send({ userId: String(session.user._id), productId: String(product._id) });
  return product;
}

const place = (session, paymentMethod) =>
  request(app).post("/api/orders").set(auth(session.token)).send({ shippingAddress: address, paymentMethod });

async function placeOrder(session, paymentMethod) {
  await fillCart(session);
  const res = await place(session, paymentMethod);
  expect(res.status).toBe(201);
  return res.body.data;
}

describe("placing orders", () => {
  test.each(["UPI", "Card", "NetBanking", "Wallet"])("new %s orders are rejected (400)", async (method) => {
    const me = await createUser();
    await fillCart(me);
    const res = await place(me, method);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("paymentMethod must be one of: COD, Online");
    expect(await Order.countDocuments()).toBe(0);
    expect(await Payment.countDocuments()).toBe(0);
    expect((await Cart.findOne({ user: String(me.user._id) })).items).toHaveLength(1);
  });

  test("Online order is Pending with a 30-minute window and one Pending razorpay Payment", async () => {
    const me = await createUser();
    const before = Date.now();
    const order = await placeOrder(me, "Online");
    expect(order.paymentStatus).toBe("Pending");
    expect(order.status).toBe("Pending");
    const expires = new Date(order.paymentExpiresAt).getTime();
    expect(expires).toBeGreaterThanOrEqual(before + 29 * MINUTE);
    expect(expires).toBeLessThanOrEqual(Date.now() + 31 * MINUTE);

    const payments = await Payment.find({ order: order._id });
    expect(payments).toHaveLength(1);
    const [payment] = payments;
    expect(payment.status).toBe("Pending");
    expect(payment.provider).toBe("razorpay");
    expect(payment.paymentMethod).toBe("Online");
    expect(payment.amount).toBe(order.totalPrice);
    expect(payment.paidAt).toBeNull();
    expect(String(payment.transactionId ?? "")).not.toMatch(/^TXN/);
    /* the cart was claimed by the order */
    expect(await Cart.findOne({ user: String(me.user._id) })).toBeNull();
  });

  test("Online is refused (503) while Razorpay is not configured, before the cart is touched", async () => {
    delete process.env.RAZORPAY_KEY_ID;
    delete process.env.RAZORPAY_KEY_SECRET;
    const me = await createUser();
    await fillCart(me);
    const res = await place(me, "Online");
    expect(res.status).toBe(503);
    expect(res.body).toEqual({ success: false, message: "Online payment is not available" });
    expect(await Order.countDocuments()).toBe(0);
    expect(await Payment.countDocuments()).toBe(0);
    expect((await Cart.findOne({ user: String(me.user._id) })).items).toHaveLength(1);
    /* COD still works */
    expect((await place(me, "COD")).status).toBe(201);
  });

  test("COD order is unchanged: Pending, no expiry, no provider", async () => {
    const me = await createUser();
    const order = await placeOrder(me, "COD");
    expect(order.paymentStatus).toBe("Pending");
    expect(order.status).toBe("Pending");
    expect(order.paymentExpiresAt).toBeNull();
    const payment = await Payment.findOne({ order: order._id });
    expect(payment.status).toBe("Pending");
    expect(payment.provider).toBeNull();
    expect(payment.paymentMethod).toBe("COD");
  });
});

describe("Razorpay id indexes", () => {
  test("payments without Razorpay ids store no razorpay fields (not even null)", async () => {
    const me = await createUser();
    const cod = await placeOrder(me, "COD");
    const online = await placeOrder(me, "Online");
    for (const id of [cod._id, online._id]) {
      const raw = await Payment.collection.findOne({ order: new Payment.base.Types.ObjectId(id) });
      expect(raw).not.toHaveProperty("razorpayOrderId");
      expect(raw).not.toHaveProperty("razorpayPaymentId");
    }
  });

  test("two COD payments coexist under the sparse unique indexes", async () => {
    await Payment.syncIndexes();
    const a = await createUser();
    const b = await createUser();
    await placeOrder(a, "COD");
    await placeOrder(b, "COD");
    await placeOrder(a, "COD");
    expect(await Payment.countDocuments({ paymentMethod: "COD" })).toBe(3);
  });

  test("two unpaid Online payments coexist, but a Razorpay id cannot be reused", async () => {
    await Payment.syncIndexes();
    const me = await createUser();
    const first = await placeOrder(me, "Online");
    const second = await placeOrder(me, "Online");
    await Payment.updateOne({ order: first._id }, { $set: { razorpayOrderId: "order_dup", razorpayPaymentId: "pay_dup" } });
    await expect(Payment.updateOne({ order: second._id }, { $set: { razorpayOrderId: "order_dup" } }))
      .rejects.toMatchObject({ code: 11000 });
    await expect(Payment.updateOne({ order: second._id }, { $set: { razorpayPaymentId: "pay_dup" } }))
      .rejects.toMatchObject({ code: 11000 });
  });
});

describe("POST /api/payments with Online", () => {
  test("is rejected (400) and changes nothing", async () => {
    const me = await createUser();
    const order = await placeOrder(me, "Online");
    const res = await request(app).post("/api/payments").set(auth(me.token))
      .send({ orderId: order._id, paymentMethod: "Online", paymentDetails: { upiId: "a@b" } });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Online payments are confirmed by Razorpay");
    const payment = await Payment.findOne({ order: order._id });
    expect(payment.status).toBe("Pending");
    expect(payment.paymentDetails.upiId).toBeNull();
    expect((await Order.findById(order._id)).paymentStatus).toBe("Pending");
  });
});

describe("cancelling Online orders", () => {
  const cancel = (token, id) => request(app).patch(`/api/orders/${id}/cancel`).set(auth(token));

  test("owner cannot cancel a paid Online order", async () => {
    const owner = await createUser();
    const order = await placeOrder(owner, "Online");
    await Order.updateOne({ _id: order._id }, { paymentStatus: "Success", status: "Confirmed" });
    const res = await cancel(owner.token, order._id);
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Contact support to cancel a paid order");
    expect((await Order.findById(order._id)).status).toBe("Confirmed");
  });

  test("admin can still cancel a paid Online order", async () => {
    const owner = await createUser();
    const admin = await createAdmin();
    const order = await placeOrder(owner, "Online");
    await Order.updateOne({ _id: order._id }, { paymentStatus: "Success", status: "Confirmed" });
    expect((await cancel(admin.token, order._id)).status).toBe(200);
    expect((await Order.findById(order._id)).status).toBe("Cancelled");
  });

  test("owner can cancel an unpaid Online order; its payment fails", async () => {
    const owner = await createUser();
    const order = await placeOrder(owner, "Online");
    expect((await cancel(owner.token, order._id)).status).toBe(200);
    const stored = await Order.findById(order._id);
    expect(stored.status).toBe("Cancelled");
    expect(stored.paymentStatus).toBe("Failed");
    expect((await Payment.findOne({ order: order._id })).status).toBe("Failed");
  });
});

describe("admin order status", () => {
  const setStatus = (token, id, status) => request(app).patch(`/api/orders/${id}/status`).set(auth(token)).send({ status });
  const deliver = (token, id) => setStatus(token, id, "Delivered");

  test.each(["Pending", "Confirmed", "Processing", "Shipped", "Out for Delivery", "Delivered"])(
    "an unpaid Online order cannot be moved to %s (409)", async (status) => {
      const owner = await createUser();
      const admin = await createAdmin();
      const order = await placeOrder(owner, "Online");
      const res = await setStatus(admin.token, order._id, status);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe("Online order is not paid");
      const stored = await Order.findById(order._id);
      expect(stored.status).toBe("Pending");
      expect(stored.paymentStatus).toBe("Pending");
    });

  test("an unpaid Online order can be cancelled", async () => {
    const owner = await createUser();
    const admin = await createAdmin();
    const order = await placeOrder(owner, "Online");
    expect((await setStatus(admin.token, order._id, "Cancelled")).status).toBe(200);
    expect((await Order.findById(order._id)).paymentStatus).toBe("Failed");
  });

  test("a paid Online order moves through fulfilment as before", async () => {
    const owner = await createUser();
    const admin = await createAdmin();
    const order = await placeOrder(owner, "Online");
    await Order.updateOne({ _id: order._id }, { paymentStatus: "Success", status: "Confirmed" });
    expect((await setStatus(admin.token, order._id, "Shipped")).status).toBe(200);
    expect((await deliver(admin.token, order._id)).status).toBe(200);
    const stored = await Order.findById(order._id);
    expect(stored.status).toBe("Delivered");
    expect(stored.paymentStatus).toBe("Success");
  });

  test.each(["COD", "Online"])("a Cancelled %s order cannot change status (409)", async (method) => {
    const owner = await createUser();
    const admin = await createAdmin();
    const order = await placeOrder(owner, method);
    expect((await setStatus(admin.token, order._id, "Cancelled")).status).toBe(200);
    for (const status of ["Pending", "Confirmed", "Delivered", "Cancelled"]) {
      const res = await setStatus(admin.token, order._id, status);
      expect(res.status).toBe(409);
      expect(res.body.message).toBe("Order is already cancelled");
    }
    expect((await Order.findById(order._id)).status).toBe("Cancelled");
  });

  test("delivering a COD order still marks it paid", async () => {
    const owner = await createUser();
    const admin = await createAdmin();
    const order = await placeOrder(owner, "COD");
    expect((await deliver(admin.token, order._id)).status).toBe(200);
    expect((await Order.findById(order._id)).paymentStatus).toBe("Success");
  });
});

describe("server errors do not leak internals", () => {
  beforeEach(() => jest.spyOn(console, "error").mockImplementation(() => {}));

  test("order routes answer a generic 500", async () => {
    const me = await createUser();
    jest.spyOn(Order, "find").mockImplementationOnce(() => { throw new Error("secret internals"); });
    const res = await request(app).get(`/api/orders/user/${me.user._id}`).set(auth(me.token));
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: "Internal server error" });
  });

  test("a failed checkout answers a generic 500 and restores the cart", async () => {
    const me = await createUser();
    await fillCart(me);
    jest.spyOn(Order, "create").mockImplementationOnce(async () => { throw new Error("secret internals"); });
    const res = await place(me, "COD");
    expect(res.status).toBe(500);
    expect(res.body.message).toBe("Internal server error");
    expect((await Cart.findOne({ user: String(me.user._id) })).items).toHaveLength(1);
  });

  test("payment routes answer a generic 500", async () => {
    const admin = await createAdmin();
    jest.spyOn(Payment, "find").mockImplementationOnce(() => { throw new Error("secret internals"); });
    const res = await request(app).get("/api/payments/all").set(auth(admin.token));
    expect(res.status).toBe(500);
    expect(JSON.stringify(res.body)).not.toContain("secret internals");
  });

  test("a malformed order id is a 404, not a 500", async () => {
    const admin = await createAdmin();
    expect((await request(app).patch("/api/orders/not-an-id/status").set(auth(admin.token)).send({ status: "Shipped" })).status).toBe(404);
  });

  test("the global handler hides 500 messages but keeps client-error messages", async () => {
    const User = require("../models/User");
    const me = await createUser();
    jest.spyOn(User, "findById").mockImplementationOnce(() => { throw new Error("secret internals"); });
    const res = await request(app).get("/api/auth/profile").set(auth(me.token));
    expect(res.status).toBe(500);
    expect(res.body).toEqual({ success: false, message: "Internal server error" });

    const bad = await request(app).post("/api/orders").set("Content-Type", "application/json").send("{ not json");
    expect(bad.status).toBe(400);
    expect(bad.body.success).toBe(false);
    expect(bad.body.message).not.toBe("Internal server error");
  });
});
