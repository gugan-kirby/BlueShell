const request                           = require("supertest");
const app                               = require("../app");
const Product                           = require("../models/Product");
const Order                             = require("../models/Order");
const Payment                           = require("../models/Payment");
const Cart                              = require("../models/Cart");
const { createUser, createAdmin, auth } = require("./helpers");

const address = { name: "A", phone: "9876543210", street: "S", city: "C", state: "TN", pincode: "600001" };

async function addToCart(session, product) {
  const res = await request(app).post("/api/cart").set(auth(session.token))
    .send({ userId: String(session.user._id), productId: String(product._id) });
  expect(res.status).toBeLessThan(300);
}

const checkout = (session, paymentMethod = "COD") =>
  request(app).post("/api/orders").set(auth(session.token)).send({ shippingAddress: address, paymentMethod });

afterEach(() => jest.restoreAllMocks());

describe("checkout cart restore", () => {
  test("merges the claimed cart into a cart started during checkout", async () => {
    const me = await createUser();
    const a  = await Product.create({ name: "A", category: "Home", price: 100, image: "a" });
    const b  = await Product.create({ name: "B", category: "Home", price: 100, image: "b" });
    await addToCart(me, a);

    jest.spyOn(Order, "create").mockImplementationOnce(async () => {
      await Cart.create({ user: String(me.user._id), items: [{ product: b._id, quantity: 1, price: 100 }] });
      throw new Error("boom");
    });
    const res = await checkout(me);
    expect(res.status).toBe(500);

    const cart = await Cart.findOne({ user: String(me.user._id) });
    expect(cart.items.map((i) => String(i.product)).sort()).toEqual([String(a._id), String(b._id)].sort());
  });

  test("restores only still-existing products after the deleted-product 400", async () => {
    const me   = await createUser();
    const gone = await Product.create({ name: "Gone", category: "Home", price: 100, image: "g" });
    const keep = await Product.create({ name: "Keep", category: "Home", price: 100, image: "k" });
    await addToCart(me, gone);
    await addToCart(me, keep);
    await Product.findByIdAndDelete(gone._id);

    const res = await checkout(me);
    expect(res.status).toBe(400);
    const cart = await Cart.findOne({ user: String(me.user._id) });
    expect(cart.items.map((i) => String(i.product))).toEqual([String(keep._id)]);
  });
});

describe("checkout cart restore, overlap", () => {
  async function race(competing) {
    const me = await createUser();
    const a  = await Product.create({ name: "A", category: "Home", price: 100, image: "a" });
    const b  = await Product.create({ name: "B", category: "Home", price: 100, image: "b" });
    const uid = String(me.user._id);
    await Cart.create({
      user: uid, coupon: "SAVE500",
      items: [{ product: a._id, quantity: 3, price: 100 }, { product: b._id, quantity: 2, price: 100 }],
    });
    jest.spyOn(Order, "create").mockImplementationOnce(async () => {
      await Cart.create({ user: uid, items: [{ product: a._id, quantity: 1, price: 100 }], ...competing });
      throw new Error("boom");
    });
    expect((await checkout(me)).status).toBe(500);
    const cart = await Cart.findOne({ user: uid });
    return { cart, a, b };
  }

  test("newer cart's quantities win, no duplicate lines, coupon carried over", async () => {
    const { cart, a, b } = await race({});
    expect(cart.items).toHaveLength(2);
    const qty = Object.fromEntries(cart.items.map((i) => [String(i.product), i.quantity]));
    expect(qty).toEqual({ [String(a._id)]: 1, [String(b._id)]: 2 });
    expect(cart.coupon).toBe("SAVE500");
  });

  test("keeps the competing cart's own coupon", async () => {
    const { cart } = await race({ coupon: "OTHER" });
    expect(cart.coupon).toBe("OTHER");
  });
});

describe("admin status cancel", () => {
  test("fails the pending payment of a COD order", async () => {
    const me    = await createUser();
    const admin = await createAdmin();
    const p     = await Product.create({ name: "A", category: "Home", price: 100, image: "a" });
    await addToCart(me, p);
    const order = (await checkout(me)).body.data;
    expect((await Payment.findOne({ order: order._id })).status).toBe("Pending");

    const res = await request(app).patch(`/api/orders/${order._id}/status`).set(auth(admin.token)).send({ status: "Cancelled" });
    expect(res.status).toBe(200);
    expect((await Payment.findOne({ order: order._id })).status).toBe("Failed");
  });
});
