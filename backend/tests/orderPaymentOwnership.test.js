const request                           = require("supertest");
const app                               = require("../app");
const Product                           = require("../models/Product");
const Order                             = require("../models/Order");
const Payment                           = require("../models/Payment");
const Contact                           = require("../models/Contact");
const Cart                              = require("../models/Cart");
const { createUser, createAdmin, auth } = require("./helpers");

const address = { name: "A", phone: "9", street: "S", city: "C", state: "TN", pincode: "600001" };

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
