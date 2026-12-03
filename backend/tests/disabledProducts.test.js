const request              = require("supertest");
const app                  = require("../app");
const Product              = require("../models/Product");
const Order                = require("../models/Order");
const Cart                 = require("../models/Cart");
const { createUser, auth } = require("./helpers");

const address = { name: "A", phone: "9876543210", street: "S", city: "C", state: "TN", pincode: "600001" };

const make = (name, extra = {}) => Product.create({ name, category: "Home", price: 100, image: "a", ...extra });
const body = (session, extra) => ({ userId: String(session.user._id), ...extra });

/* ── Disabled products are not purchasable ── */
describe("disabled products", () => {
  test("cart add returns 404", async () => {
    const me  = await createUser();
    const off = await make("Off", { status: "Disabled" });
    const res = await request(app).post("/api/cart").set(auth(me.token)).send(body(me, { productId: String(off._id) }));
    expect(res.status).toBe(404);
    expect(res.body.message).toBe("Product not found");
  });

  test("wishlist add and toggle-add return 404", async () => {
    const me  = await createUser();
    const off = await make("Off", { status: "Disabled" });
    const add = await request(app).post("/api/wishlist").set(auth(me.token)).send(body(me, { productId: String(off._id) }));
    const tog = await request(app).post("/api/wishlist/toggle").set(auth(me.token)).send(body(me, { productId: String(off._id) }));
    expect(add.status).toBe(404);
    expect(tog.status).toBe(404);
  });

  test("toggle can still remove a product that was disabled afterwards", async () => {
    const me   = await createUser();
    const prod = await make("Soon off");
    await request(app).post("/api/wishlist/toggle").set(auth(me.token)).send(body(me, { productId: String(prod._id) }));
    await Product.updateOne({ _id: prod._id }, { status: "Disabled" });
    const res = await request(app).post("/api/wishlist/toggle").set(auth(me.token)).send(body(me, { productId: String(prod._id) }));
    expect(res.status).toBe(200);
    expect(res.body.added).toBe(false);
  });

  test("wishlist PUT keeps only active products", async () => {
    const me  = await createUser();
    const on  = await make("On");
    const off = await make("Off", { status: "Disabled" });
    const res = await request(app).put("/api/wishlist").set(auth(me.token))
      .send(body(me, { productIds: [String(on._id), String(off._id)] }));
    expect(res.status).toBe(200);
    expect(res.body.data.map((p) => p.name)).toEqual(["On"]);
  });

  test("checkout rejects a cart item disabled after it was added", async () => {
    const me  = await createUser();
    const on  = await make("On");
    const off = await make("Soon off");
    for (const p of [on, off]) {
      const r = await request(app).post("/api/cart").set(auth(me.token)).send(body(me, { productId: String(p._id) }));
      expect(r.status).toBe(201);
    }
    await Product.updateOne({ _id: off._id }, { status: "Disabled" });

    const res = await request(app).post("/api/orders").set(auth(me.token))
      .send({ shippingAddress: address, paymentMethod: "COD" });
    expect(res.status).toBe(400);
    expect(res.body.message).toBe("Some items in your cart are no longer available");
    expect(await Order.countDocuments()).toBe(0);

    const cart = await Cart.findOne({ user: me.user._id });
    expect(cart.items.map((i) => String(i.product))).toEqual([String(on._id)]);
  });
});

/* ── Cart and wishlist views hide products that were disabled afterwards ── */
describe("disabled products already in carts and wishlists", () => {
  async function cartWith(me, ...prods) {
    for (const p of prods) {
      const r = await request(app).post("/api/cart").set(auth(me.token)).send(body(me, { productId: String(p._id) }));
      expect(r.status).toBe(201);
    }
  }
  const itemUrl = (me, p) => `/api/cart/${me.user._id}/items/${p._id}`;

  test("GET cart leaves out disabled items and their totals", async () => {
    const me  = await createUser();
    const on  = await make("On");
    const off = await make("Soon off", { price: 500 });
    await cartWith(me, on, off);
    await Product.updateOne({ _id: off._id }, { status: "Disabled" });

    const res = await request(app).get(`/api/cart/${me.user._id}`).set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.data.items.map((i) => i.product.name)).toEqual(["On"]);
    expect(res.body.data.itemCount).toBe(1);
    expect(res.body.data.subtotal).toBe(100);
  });

  test("a cart holding only a disabled item reports itemCount 0", async () => {
    const me  = await createUser();
    const off = await make("Soon off");
    await cartWith(me, off);
    await Product.updateOne({ _id: off._id }, { status: "Disabled" });
    const res = await request(app).get(`/api/cart/${me.user._id}`).set(auth(me.token));
    expect(res.body.data.itemCount).toBe(0);
    expect(res.body.data.total).toBe(0);
  });

  test("setting a quantity above 0 on a disabled item is 404, removing (0) still works", async () => {
    const me  = await createUser();
    const off = await make("Soon off");
    await cartWith(me, off);
    await Product.updateOne({ _id: off._id }, { status: "Disabled" });

    const up = await request(app).put(itemUrl(me, off)).set(auth(me.token)).send({ quantity: 5 });
    expect(up.status).toBe(404);
    expect(up.body.message).toBe("Product not found");

    const rm = await request(app).put(itemUrl(me, off)).set(auth(me.token)).send({ quantity: 0 });
    expect(rm.status).toBe(200);
    expect((await Cart.findOne({ user: me.user._id })).items).toHaveLength(0);
  });

  test("coupon discount is computed on the buyable subtotal only", async () => {
    const me  = await createUser();
    const on  = await make("On");
    const off = await make("Soon off", { price: 1000 });
    await cartWith(me, on, off);
    await Product.updateOne({ _id: off._id }, { status: "Disabled" });

    const res = await request(app).post("/api/cart/coupon").set(auth(me.token)).send(body(me, { code: "SAVE500" }));
    expect(res.status).toBe(200);
    expect(res.body.data.discountAmount).toBe(100);
    const cart = await request(app).get(`/api/cart/${me.user._id}`).set(auth(me.token));
    expect(cart.body.data.discountAmount).toBe(100);
  });

  test("wishlist GET does not return a product disabled after it was added", async () => {
    const me  = await createUser();
    const on  = await make("On");
    const off = await make("Soon off");
    for (const p of [on, off]) {
      await request(app).post("/api/wishlist").set(auth(me.token)).send(body(me, { productId: String(p._id) }));
    }
    await Product.updateOne({ _id: off._id }, { status: "Disabled" });
    const res = await request(app).get(`/api/wishlist?userId=${me.user._id}`).set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.data.map((p) => p.name)).toEqual(["On"]);
  });
});

/* ── Product list query hardening ── */
describe("product list query", () => {
  test("?sort=constructor falls back to the default order", async () => {
    expect((await request(app).get("/api/products?sort=constructor")).status).toBe(200);
  });

  test.each(["category[$regex]=.*", "brand[$ne]=x"])("?%s is rejected", async (q) => {
    expect((await request(app).get(`/api/products?${q}`)).status).toBe(400);
  });
});
