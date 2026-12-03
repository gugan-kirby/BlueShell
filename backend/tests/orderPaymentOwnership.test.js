const request                           = require("supertest");
const app                               = require("../app");
const Product                           = require("../models/Product");
const Order                             = require("../models/Order");
const Payment                           = require("../models/Payment");
const Contact                           = require("../models/Contact");
const Cart                              = require("../models/Cart");
const { createUser, createAdmin, auth } = require("./helpers");

const address = { name: "A", phone: "9876543210", street: "S", city: "C", state: "TN", pincode: "600001" };

async function fillCart(session) {
  const product = await Product.create({ name: "Mug", category: "Home", price: 300, image: "mug" });
  await request(app).post("/api/cart").set(auth(session.token))
    .send({ userId: String(session.user._id), productId: String(product._id) });
  return product;
}

async function placeOrderFor(session) {
  await fillCart(session);
  const res = await request(app).post("/api/orders").set(auth(session.token))
    .send({ shippingAddress: address, paymentMethod: "COD" });
  expect(res.status).toBe(201);
  return res.body.data;
}

describe("orders", () => {
  test("placing an order requires sign-in", async () => {
    const res = await request(app).post("/api/orders").send({ shippingAddress: address, paymentMethod: "COD" });
    expect(res.status).toBe(401);
  });

  test("order uses the token's cart and user, never body.userId", async () => {
    const me = await createUser();
    const victim = await createUser();
    await fillCart(victim);
    await fillCart(me);
    const res = await request(app).post("/api/orders").set(auth(me.token))
      .send({ userId: String(victim.user._id), shippingAddress: address, paymentMethod: "COD" });
    expect(res.status).toBe(201);
    expect(String(res.body.data.user)).toBe(String(me.user._id));
    /* victim's cart must be untouched */
    const victimCart = await Cart.findOne({ user: String(victim.user._id) });
    expect(victimCart.items).toHaveLength(1);
  });

  test("user cannot list another user's orders", async () => {
    const me = await createUser();
    const victim = await createUser();
    expect((await request(app).get(`/api/orders/user/${victim.user._id}`).set(auth(me.token))).status).toBe(403);
  });

  test("admin gets 404 (not 500) for a malformed user id", async () => {
    const admin = await createAdmin();
    expect((await request(app).get("/api/orders/user/not-an-id").set(auth(admin.token))).status).toBe(404);
  });

  test("user can list their own orders", async () => {
    const me = await createUser();
    await placeOrderFor(me);
    const res = await request(app).get(`/api/orders/user/${me.user._id}`).set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
  });

  test("user cannot read or cancel another user's order (looks like 404)", async () => {
    const victim = await createUser();
    const order = await placeOrderFor(victim);
    const me = await createUser();
    expect((await request(app).get(`/api/orders/${order._id}`).set(auth(me.token))).status).toBe(404);
    expect((await request(app).patch(`/api/orders/${order._id}/cancel`).set(auth(me.token))).status).toBe(404);
    expect((await Order.findById(order._id)).status).toBe("Pending");
  });

  test("owner can cancel their own order; admin can read any order", async () => {
    const owner = await createUser();
    const order = await placeOrderFor(owner);
    const admin = await createAdmin();
    expect((await request(app).get(`/api/orders/${order._id}`).set(auth(admin.token))).status).toBe(200);
    expect((await request(app).get(`/api/orders/${order._id}`).set(auth(owner.token))).status).toBe(200);
    expect((await request(app).patch(`/api/orders/${order._id}/cancel`).set(auth(owner.token))).status).toBe(200);
  });

  test("order lookups reject malformed ids with 404, not 500", async () => {
    const me = await createUser();
    expect((await request(app).get("/api/orders/not-an-id").set(auth(me.token))).status).toBe(404);
  });

  test.each([
    ["missing shippingAddress", { paymentMethod: "COD" }],
    ["string shippingAddress", { shippingAddress: "x", paymentMethod: "COD" }],
    ["unknown paymentMethod", { shippingAddress: address, paymentMethod: "Bitcoin" }],
    ["object field in address", { shippingAddress: { ...address, city: { $ne: null } }, paymentMethod: "COD" }],
  ])("placing an order with %s is a 400", async (_label, body) => {
    const me = await createUser();
    await fillCart(me);
    expect((await request(app).post("/api/orders").set(auth(me.token)).send(body)).status).toBe(400);
  });
});

describe("payments", () => {
  test("user cannot create a payment for another user's order", async () => {
    const victim = await createUser();
    const order = await placeOrderFor(victim);
    const me = await createUser();
    const before = await Payment.countDocuments();
    const res = await request(app).post("/api/payments").set(auth(me.token)).send({ orderId: order._id, paymentMethod: "UPI" });
    expect(res.status).toBe(404);
    expect(await Payment.countDocuments()).toBe(before);
  });

  test("user cannot list another user's payments", async () => {
    const me = await createUser();
    const victim = await createUser();
    expect((await request(app).get(`/api/payments/user/${victim.user._id}`).set(auth(me.token))).status).toBe(403);
  });

  test("user cannot read another user's payment", async () => {
    const victim = await createUser();
    await placeOrderFor(victim);
    const payment = await Payment.findOne({ user: victim.user._id });
    const me = await createUser();
    expect((await request(app).get(`/api/payments/${payment._id}`).set(auth(me.token))).status).toBe(404);
    expect((await request(app).get(`/api/payments/${payment._id}`).set(auth(victim.token))).status).toBe(200);
  });

  test("payments require sign-in", async () => {
    expect((await request(app).post("/api/payments").send({ orderId: "64b000000000000000000000", paymentMethod: "UPI" })).status).toBe(401);
  });
});

describe("contact", () => {
  test("anonymous message is stored without a user even if body.userId is sent", async () => {
    const res = await request(app).post("/api/contact")
      .send({ name: "A", email: "a@test.com", subject: "Hi", message: "Hello", userId: "64b000000000000000000000" });
    expect(res.status).toBe(201);
    expect((await Contact.findById(res.body.data._id)).user).toBeNull();
  });

  test("signed-in message is linked to the token's user", async () => {
    const me = await createUser();
    const res = await request(app).post("/api/contact").set(auth(me.token))
      .send({ name: "M", email: "m@test.com", subject: "S", message: "M" });
    expect(String((await Contact.findById(res.body.data._id)).user)).toBe(String(me.user._id));
  });

  test("listing messages requires sign-in and returns only the caller's own", async () => {
    const me = await createUser();
    const other = await createUser();
    await request(app).post("/api/contact").set(auth(other.token)).send({ name: "O", email: "o@test.com", subject: "S", message: "M" });
    await request(app).post("/api/contact").set(auth(me.token)).send({ name: "M", email: "m@test.com", subject: "S", message: "M" });
    expect((await request(app).get(`/api/contact?userId=${other.user._id}`)).status).toBe(401);
    const res = await request(app).get(`/api/contact?userId=${other.user._id}`).set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect(res.body.data[0].email).toBe("m@test.com");
  });
});

describe("checkout integrity", () => {
  const post = (session, body) => request(app).post("/api/orders").set(auth(session.token)).send(body);

  test("concurrent checkouts of one cart create exactly one order and payment", async () => {
    const me = await createUser();
    await fillCart(me);
    const results = await Promise.all([1, 2, 3].map(() => post(me, { shippingAddress: address, paymentMethod: "COD" })));
    expect(results.map((r) => r.status).sort()).toEqual([201, 400, 400]);
    expect(await Order.countDocuments()).toBe(1);
    expect(await Payment.countDocuments()).toBe(1);
  });

  test("a deleted product in the cart is a 400 and is not restored", async () => {
    const me = await createUser();
    const product = await fillCart(me);
    await Product.findByIdAndDelete(product._id);
    const res = await post(me, { shippingAddress: address, paymentMethod: "COD" });
    expect(res.status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
    expect(await Cart.findOne({ user: String(me.user._id) })).toBeNull();
  });

  test("an empty cart is a 400", async () => {
    const me = await createUser();
    expect((await post(me, { shippingAddress: address, paymentMethod: "COD" })).status).toBe(400);
  });

  test("failed requests create nothing and leave the cart intact", async () => {
    const me = await createUser();
    await fillCart(me);
    expect((await request(app).post("/api/orders").send({ shippingAddress: address, paymentMethod: "COD" })).status).toBe(401);
    expect((await post(me, { shippingAddress: address, paymentMethod: "Bitcoin" })).status).toBe(400);
    expect(await Order.countDocuments()).toBe(0);
    expect(await Payment.countDocuments()).toBe(0);
    expect((await Cart.findOne({ user: String(me.user._id) })).items).toHaveLength(1);
  });

  test("unknown address keys are stripped and values trimmed", async () => {
    const me = await createUser();
    await fillCart(me);
    const res = await post(me, { shippingAddress: { ...address, name: "  Ann  ", evil: "x" }, paymentMethod: "COD" });
    expect(res.status).toBe(201);
    expect(res.body.data.shippingAddress.name).toBe("Ann");
    expect(res.body.data.shippingAddress.evil).toBeUndefined();
  });

  test.each([
    ["whitespace-only pincode", { pincode: "   " }],
    ["non-numeric pincode", { pincode: "abcdef" }],
    ["5-digit pincode", { pincode: "60001" }],
    ["bad phone", { phone: "call me" }],
    ["over-long street", { street: "x".repeat(201) }],
  ])("address with %s is a 400", async (_label, patch) => {
    const me = await createUser();
    await fillCart(me);
    expect((await post(me, { shippingAddress: { ...address, ...patch }, paymentMethod: "COD" })).status).toBe(400);
  });

  test("admin can list another user's orders and payments", async () => {
    const owner = await createUser();
    await placeOrderFor(owner);
    const admin = await createAdmin();
    const orders = await request(app).get(`/api/orders/user/${owner.user._id}`).set(auth(admin.token));
    const payments = await request(app).get(`/api/payments/user/${owner.user._id}`).set(auth(admin.token));
    expect(orders.status).toBe(200);
    expect(payments.status).toBe(200);
    expect(payments.body.data).toHaveLength(1);
  });
});

describe("cancellation", () => {
  const cancel = (token, id) => request(app).patch(`/api/orders/${id}/cancel`).set(auth(token));

  test.each(["Shipped", "Out for Delivery", "Delivered"])("owner cannot cancel a %s order", async (status) => {
    const owner = await createUser();
    const order = await placeOrderFor(owner);
    await Order.findByIdAndUpdate(order._id, { status });
    expect((await cancel(owner.token, order._id)).status).toBe(400);
    expect((await Order.findById(order._id)).status).toBe(status);
  });

  test("owner cancel stores Cancelled and fails the pending payment", async () => {
    const owner = await createUser();
    const order = await placeOrderFor(owner);
    expect((await cancel(owner.token, order._id)).status).toBe(200);
    expect((await Order.findById(order._id)).status).toBe("Cancelled");
    expect((await Payment.findOne({ order: order._id })).status).toBe("Failed");
  });

  test("admin can cancel another user's pending order, and a Delivered one is refused", async () => {
    const owner = await createUser();
    const admin = await createAdmin();
    const order = await placeOrderFor(owner);
    expect((await cancel(admin.token, order._id)).status).toBe(200);
    const second = await placeOrderFor(owner);
    await Order.findByIdAndUpdate(second._id, { status: "Delivered" });
    expect((await cancel(admin.token, second._id)).status).toBe(400);
  });
});

describe("payment creation is idempotent", () => {
  const pay = (session, body) => request(app).post("/api/payments").set(auth(session.token)).send(body);
  /* New orders are COD or Online. UPI/Card orders now exist only as pre-Razorpay data, which the
     old simulated gateway stored as paid; recreate that shape in the DB to keep covering them. */
  const placeWith = async (session, paymentMethod) => {
    await fillCart(session);
    const placeAs = ["COD", "Online"].includes(paymentMethod) ? paymentMethod : "COD";
    const res = await request(app).post("/api/orders").set(auth(session.token)).send({ shippingAddress: address, paymentMethod: placeAs });
    expect(res.status).toBe(201);
    if (placeAs === paymentMethod) return res.body.data;
    await Order.updateOne({ _id: res.body.data._id }, { paymentMethod, paymentStatus: "Success" });
    await Payment.updateOne({ order: res.body.data._id }, { paymentMethod, status: "Success", transactionId: "TXN1", paidAt: new Date() });
    return { ...res.body.data, paymentMethod, paymentStatus: "Success" };
  };

  test("a different method than the order's is a 400 and changes nothing", async () => {
    const me = await createUser();
    const order = await placeWith(me, "COD");
    expect((await pay(me, { orderId: order._id, paymentMethod: "UPI" })).status).toBe(400);
    expect((await Order.findById(order._id)).paymentStatus).toBe("Pending");
  });

  test("posting the same method twice returns 200 and keeps one payment", async () => {
    const me = await createUser();
    const order = await placeWith(me, "COD");
    expect((await pay(me, { orderId: order._id, paymentMethod: "COD" })).status).toBe(200);
    expect((await pay(me, { orderId: order._id, paymentMethod: "COD" })).status).toBe(200);
    expect(await Payment.countDocuments()).toBe(1);
  });

  test("details are attached to the existing payment without changing its status", async () => {
    const me = await createUser();
    const order = await placeWith(me, "UPI");
    const res = await pay(me, { orderId: order._id, paymentMethod: "UPI", paymentDetails: { upiId: "a@b" } });
    expect(res.status).toBe(200);
    const stored = await Payment.findOne({ order: order._id });
    expect(stored.paymentDetails.upiId).toBe("a@b");
    expect(stored.status).toBe("Success");
  });

  test("a cancelled order is a 409", async () => {
    const me = await createUser();
    const order = await placeWith(me, "COD");
    await Order.findByIdAndUpdate(order._id, { status: "Cancelled" });
    expect((await pay(me, { orderId: order._id, paymentMethod: "COD" })).status).toBe(409);
  });

  test.each([
    ["long cardLast4", { orderMethod: "Card", paymentMethod: "Card", paymentDetails: { cardLast4: "4111111111111111" } }, 400],
    ["object upiId", { orderMethod: "UPI", paymentMethod: "UPI", paymentDetails: { upiId: { $ne: null } } }, 400],
    ["unknown method", { orderMethod: "COD", paymentMethod: "Bitcoin" }, 400],
    ["non-object details", { orderMethod: "UPI", paymentMethod: "UPI", paymentDetails: "x" }, 400],
  ])("%s is rejected", async (_label, { orderMethod, ...body }, status) => {
    const me = await createUser();
    const order = await placeWith(me, orderMethod);
    expect((await pay(me, { orderId: order._id, ...body })).status).toBe(status);
  });

  test("object orderId is a 404 and a malformed payment id is a 404", async () => {
    const me = await createUser();
    expect((await pay(me, { orderId: { $ne: null }, paymentMethod: "COD" })).status).toBe(404);
    expect((await request(app).get("/api/payments/not-an-id").set(auth(me.token))).status).toBe(404);
  });

  test("a legacy order with no payments gets a Pending payment and keeps its paymentStatus", async () => {
    const me = await createUser();
    const order = await placeWith(me, "UPI");
    await Payment.deleteMany({ order: order._id });
    const res = await pay(me, { orderId: order._id, paymentMethod: "UPI" });
    expect(res.status).toBe(201);
    expect(res.body.data.status).toBe("Pending");
    expect((await Payment.findOne({ order: order._id })).paidAt).toBeNull();
    expect((await Order.findById(order._id)).paymentStatus).toBe("Success");
  });

  test("an order whose payment failed cannot be revived (409, nothing changes)", async () => {
    const me = await createUser();
    const order = await placeWith(me, "UPI");
    await Payment.updateOne({ order: order._id }, { status: "Failed" });
    const res = await pay(me, { orderId: order._id, paymentMethod: "UPI" });
    expect(res.status).toBe(409);
    expect(await Payment.countDocuments({ order: order._id })).toBe(1);
    expect((await Payment.findOne({ order: order._id })).status).toBe("Failed");
    expect((await Order.findById(order._id)).paymentStatus).toBe("Success");
  });
});

describe("contact validation", () => {
  const send = (body) => request(app).post("/api/contact").send(body);
  const valid = { name: "A", email: "a@test.com", subject: "Hi", message: "Hello" };

  test("valid message is a 201", async () => expect((await send(valid)).status).toBe(201));
  test("bad email is a 400", async () => expect((await send({ ...valid, email: "nope" })).status).toBe(400));
  test("5001-char message is a 400", async () => expect((await send({ ...valid, message: "x".repeat(5001) })).status).toBe(400));
  test("a pathological email is rejected fast", async () => {
    const started = Date.now();
    const res = await send({ ...valid, email: "a@" + ".".repeat(100000) });
    expect(res.status).toBe(400);
    expect(Date.now() - started).toBeLessThan(1000);
  });
  test("plain and dotted emails are accepted", async () => {
    expect((await send({ ...valid, email: "a@b.co" })).status).toBe(201);
    expect((await send({ ...valid, email: "first.last@mail.example.com" })).status).toBe(201);
  });
  test("over-long name is a 400", async () => expect((await send({ ...valid, name: "x".repeat(101) })).status).toBe(400));
  test("non-string fields are a 400", async () => {
    expect((await send({ ...valid, subject: { $ne: null } })).status).toBe(400);
    expect((await send({ ...valid, message: 5 })).status).toBe(400);
  });
});
