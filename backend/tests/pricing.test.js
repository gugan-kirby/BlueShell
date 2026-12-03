const request                           = require("supertest");
const app                               = require("../app");
const Product                           = require("../models/Product");
const { discountFor }                   = require("../utils/pricing");
const { createUser, createAdmin, auth } = require("./helpers");

describe("discountFor", () => {
  test("percentage coupon", () => expect(discountFor("WELCOME20", 1000)).toBe(200));
  test("flat coupon is capped at the subtotal", () => {
    expect(discountFor("SAVE500", 2000)).toBe(500);
    expect(discountFor("SAVE500", 300)).toBe(300);
  });
  test("unknown code gives 0", () => expect(discountFor("NOPE", 1000)).toBe(0));
  test("lowercase or padded code works", () => expect(discountFor("  welcome20 ", 1000)).toBe(200));
  test("non-string gives 0", () => {
    expect(discountFor(null, 1000)).toBe(0);
    expect(discountFor({ $ne: null }, 1000)).toBe(0);
  });
  test("discount is rounded to whole rupees", () => expect(discountFor("BLUESHELL10", 1299)).toBe(130));
  test("flat coupon never exceeds a fractional subtotal", () => expect(discountFor("SAVE500", 99.99)).toBe(99.99));
  test("subtotal 0 gives 0", () => expect(discountFor("SAVE500", 0)).toBe(0));
});

test("lowering quantity after applying a coupon shrinks the discount at checkout", async () => {
  const { user, token } = await createUser();
  const H = auth(token);
  const userId = String(user._id);
  const product = await Product.create({ name: "Mug", category: "Home", price: 300, image: "mug" });
  const productId = String(product._id);

  await request(app).post("/api/cart").set(H).send({ userId, productId, quantity: 99 });
  const applied = await request(app).post("/api/cart/coupon").set(H).send({ userId, code: "WELCOME20" });
  expect(applied.status).toBe(200);
  await request(app).put(`/api/cart/${userId}/items/${productId}`).set(H).send({ quantity: 1 });

  const res = await request(app)
    .post("/api/orders")
    .set(H)
    .send({
      userId,
      shippingAddress: { name: "A", phone: "9", street: "S", city: "C", state: "TN", pincode: "600001" },
      paymentMethod: "COD",
    });
  expect(res.status).toBe(201);
  expect(res.body.data.discountAmount).toBe(60);
  expect(res.body.data.totalPrice).toBe(339);
});

test("non-string coupon code is a 400, not a 500", async () => {
  const res = await request(app).post("/api/cart/coupon").send({ userId: "guest_abcdefg", code: { $ne: null } });
  expect(res.status).toBe(400);
});

test("a fractional coupon discount is rounded on the order", async () => {
  const { user, token } = await createUser();
  const H = auth(token);
  const userId = String(user._id);
  const product = await Product.create({ name: "Lamp", category: "Home", price: 1299, image: "lamp" });
  await request(app).post("/api/cart").set(H).send({ userId, productId: String(product._id) });
  await request(app).post("/api/cart/coupon").set(H).send({ userId, code: "BLUESHELL10" });

  const res = await request(app)
    .post("/api/orders")
    .set(H)
    .send({
      userId,
      shippingAddress: { name: "A", phone: "9", street: "S", city: "C", state: "TN", pincode: "600001" },
      paymentMethod: "COD",
    });
  expect(res.status).toBe(201);
  expect(res.body.data.discountAmount).toBe(130);
  expect(res.body.data.totalPrice).toBe(1169);
});

test("admin cart listing hides the legacy discountAmount field", async () => {
  const { user, token } = await createUser();
  const product = await Product.create({ name: "Cup", category: "Home", price: 100, image: "cup" });
  await request(app).post("/api/cart").set(auth(token)).send({ userId: String(user._id), productId: String(product._id) });
  const admin = await createAdmin();
  const res = await request(app).get("/api/cart").set(auth(admin.token));
  expect(res.status).toBe(200);
  expect(res.body.data.length).toBeGreaterThan(0);
  for (const cart of res.body.data) expect(cart).not.toHaveProperty("discountAmount");
});
