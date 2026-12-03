const request              = require("supertest");
const app                  = require("../app");
const Product              = require("../models/Product");
const Cart                 = require("../models/Cart");
const Wishlist             = require("../models/Wishlist");
const { createUser, auth } = require("./helpers");

const GUEST = "guest_abc123xyz";
let product;

beforeEach(async () => {
  product = await Product.create({ name: "Mug", category: "Home", price: 300, image: "mug" });
});

describe("cart", () => {
  test("guest can add to and read their own guest cart", async () => {
    const add = await request(app).post("/api/cart").send({ userId: GUEST, productId: String(product._id) });
    expect(add.status).toBe(201);
    const read = await request(app).get(`/api/cart/${GUEST}`);
    expect(read.body.data.itemCount).toBe(1);
  });

  test("anonymous caller cannot read a real user's cart", async () => {
    const victim = await createUser();
    expect((await request(app).get(`/api/cart/${victim.user._id}`)).status).toBe(401);
  });

  test("anonymous caller without any id is rejected", async () => {
    expect((await request(app).post("/api/cart").send({ productId: String(product._id) })).status).toBe(401);
  });

  test("signed-in user cannot read another user's cart", async () => {
    const me = await createUser();
    const victim = await createUser();
    const res = await request(app).get(`/api/cart/${victim.user._id}`).set(auth(me.token));
    expect(res.status).toBe(403);
  });

  test("signed-in user cannot write into another user's cart", async () => {
    const me = await createUser();
    const victim = await createUser();
    const res = await request(app)
      .post("/api/cart")
      .set(auth(me.token))
      .send({ userId: String(victim.user._id), productId: String(product._id) });
    expect(res.status).toBe(403);
  });

  test("signed-in user cannot clear or edit another user's cart via any route", async () => {
    const me = await createUser();
    const victim = await createUser();
    const v = String(victim.user._id);
    const p = String(product._id);
    const H = auth(me.token);
    expect((await request(app).delete(`/api/cart/clear/${v}`).set(H)).status).toBe(403);
    expect((await request(app).put(`/api/cart/${v}/items/${p}`).set(H).send({ quantity: 2 })).status).toBe(403);
    expect((await request(app).delete(`/api/cart/${v}/items/${p}`).set(H)).status).toBe(403);
    expect((await request(app).put(`/api/cart/${p}?userId=${v}`).set(H).send({ quantity: 2 })).status).toBe(403);
    expect((await request(app).delete(`/api/cart/${p}?userId=${v}`).set(H)).status).toBe(403);
    expect((await request(app).post("/api/cart/coupon").set(H).send({ userId: v, code: "BLUESHELL10" })).status).toBe(403);
  });

  test("signed-in user reads their own cart", async () => {
    const me = await createUser();
    await request(app).post("/api/cart").set(auth(me.token)).send({ userId: String(me.user._id), productId: String(product._id) });
    const res = await request(app).get(`/api/cart/${me.user._id}`).set(auth(me.token));
    expect(res.status).toBe(200);
    expect(res.body.data.itemCount).toBe(1);
  });

  test.each([-3, 0, 1.5, 100, "abc"])("rejects quantity %p on add", async (quantity) => {
    const res = await request(app).post("/api/cart").send({ userId: GUEST, productId: String(product._id), quantity });
    expect(res.status).toBe(400);
  });
});

describe("wishlist", () => {
  test("signed-in user cannot toggle another user's wishlist", async () => {
    const me = await createUser();
    const victim = await createUser();
    const res = await request(app)
      .post("/api/wishlist/toggle")
      .set(auth(me.token))
      .send({ userId: String(victim.user._id), productId: String(product._id) });
    expect(res.status).toBe(403);
  });

  test("anonymous caller cannot read a real user's wishlist", async () => {
    const victim = await createUser();
    expect((await request(app).get(`/api/wishlist?userId=${victim.user._id}`)).status).toBe(401);
  });

  test("signed-in user cannot replace or clear another user's wishlist", async () => {
    const me = await createUser();
    const victim = await createUser();
    const v = String(victim.user._id);
    const H = auth(me.token);
    expect((await request(app).put("/api/wishlist").set(H).send({ userId: v, productIds: [] })).status).toBe(403);
    expect((await request(app).delete(`/api/wishlist/clear/${v}`).set(H)).status).toBe(403);
    expect((await request(app).delete(`/api/wishlist/${product._id}?userId=${v}`).set(H)).status).toBe(403);
  });

  test("guest can toggle their own wishlist", async () => {
    const res = await request(app).post("/api/wishlist/toggle").send({ userId: GUEST, productId: String(product._id) });
    expect(res.status).toBe(200);
    expect(res.body.added).toBe(true);
  });
});

describe("victim data is untouched by rejected calls", () => {
  test("cross-user attempts leave the victim's cart as it was", async () => {
    const me = await createUser();
    const victim = await createUser();
    const v = String(victim.user._id);
    const p = String(product._id);
    const H = auth(me.token);
    await Cart.create({ user: v, items: [{ product: product._id, quantity: 2, price: 300 }] });
    await request(app).delete(`/api/cart/clear/${v}`).set(H);
    await request(app).put(`/api/cart/${v}/items/${p}`).set(H).send({ quantity: 9 });
    await request(app).delete(`/api/cart/${v}/items/${p}`).set(H);
    await request(app).post("/api/cart").set(H).send({ userId: v, productId: p });
    const cart = await Cart.findOne({ user: v });
    expect(cart.items).toHaveLength(1);
    expect(cart.items[0].quantity).toBe(2);
  });
});

describe("signed-in success paths", () => {
  test("update, alias update, alias delete and clear work on own cart", async () => {
    const me = await createUser();
    const self = String(me.user._id);
    const p = String(product._id);
    const H = auth(me.token);
    await request(app).post("/api/cart").set(H).send({ userId: self, productId: p });
    expect((await request(app).put(`/api/cart/${self}/items/${p}`).set(H).send({ quantity: 3 })).body.data.itemCount).toBe(3);
    expect((await request(app).put(`/api/cart/${p}?userId=${self}`).set(H).send({ quantity: 4 })).body.data.itemCount).toBe(4);
    expect((await request(app).delete(`/api/cart/${p}?userId=${self}`).set(H)).body.data.itemCount).toBe(0);
    await request(app).post("/api/cart").set(H).send({ productId: p });
    expect((await request(app).delete(`/api/cart/clear/${self}`).set(H)).status).toBe(200);
    expect(await Cart.findOne({ user: self })).toBeNull();
  });

  test("wishlist toggle then read returns the product", async () => {
    const me = await createUser();
    const self = String(me.user._id);
    const H = auth(me.token);
    await request(app).post("/api/wishlist/toggle").set(H).send({ userId: self, productId: String(product._id) });
    const res = await request(app).get(`/api/wishlist?userId=${self}`).set(H);
    expect(res.body.data).toHaveLength(1);
  });
});

describe("identity edge cases", () => {
  test("invalid token with a real id is 401", async () => {
    const victim = await createUser();
    const res = await request(app).get(`/api/cart/${victim.user._id}`).set(auth("garbage"));
    expect(res.status).toBe(401);
  });

  test("signed-in user claiming a guest id is 403", async () => {
    const me = await createUser();
    expect((await request(app).get(`/api/cart/${GUEST}`).set(auth(me.token))).status).toBe(403);
  });

  test.each([{ $ne: null }, ["guest_abcdefg"]])("non-string userId %j is 400", async (userId) => {
    const res = await request(app).post("/api/cart").send({ userId, productId: String(product._id) });
    expect(res.status).toBe(400);
  });

  test.each([
    ["guest_abcde", 401],
    ["guest_" + "a".repeat(41), 401],
    ["guest_ABCDEF", 401],
    ["guest_abcdef", 201],
  ])("guest id %s -> %i", async (userId, status) => {
    const res = await request(app).post("/api/cart").send({ userId, productId: String(product._id) });
    expect(res.status).toBe(status);
  });
});

describe("cart quantity rules", () => {
  const addOne = () => request(app).post("/api/cart").send({ userId: GUEST, productId: String(product._id) });

  test.each([1.5, "abc", undefined, 100, 1e9])("PUT quantity %p is 400", async (quantity) => {
    await addOne();
    const res = await request(app).put(`/api/cart/${GUEST}/items/${product._id}`).send({ quantity });
    expect(res.status).toBe(400);
  });

  test("PUT quantity 0 removes the item", async () => {
    await addOne();
    const res = await request(app).put(`/api/cart/${GUEST}/items/${product._id}`).send({ quantity: 0 });
    expect(res.status).toBe(200);
    expect(res.body.data.itemCount).toBe(0);
  });

  test("repeated adds cannot exceed 99 per item", async () => {
    const add = () => request(app).post("/api/cart").send({ userId: GUEST, productId: String(product._id), quantity: 60 });
    expect((await add()).status).toBe(201);
    expect((await add()).status).toBe(400);
    expect((await Cart.findOne({ user: GUEST })).items[0].quantity).toBe(60);
  });
});

describe("productId validation", () => {
  test.each([
    ["real user id", () => ({ _id: "0123456789abcdef01234567" })],
    ["junk", () => "zzz"],
    ["operator object", () => ({ $ne: null })],
  ])("cart add and wishlist add/toggle reject %s with 400", async (_n, make) => {
    const productId = make();
    const body = { userId: GUEST, productId };
    for (const [path] of [["/api/cart"], ["/api/wishlist"], ["/api/wishlist/toggle"]]) {
      expect((await request(app).post(path).send(body)).status).toBe(400);
    }
  });

  test("wishlist toggle of a missing product is 404", async () => {
    const res = await request(app).post("/api/wishlist/toggle").send({ userId: GUEST, productId: "0123456789abcdef01234567" });
    expect(res.status).toBe(404);
  });
});

describe("wishlist replace", () => {
  const put = (productIds) => request(app).put("/api/wishlist").send({ userId: GUEST, productIds });

  test("non-array is 400", async () => {
    expect((await put("nope")).status).toBe(400);
    expect((await put([{ $ne: null }])).status).toBe(400);
  });

  test("unknown ids are dropped and duplicates deduped", async () => {
    const id = String(product._id);
    const res = await put([id, id, "0123456789abcdef01234567"]);
    expect(res.status).toBe(200);
    expect(res.body.data).toHaveLength(1);
    expect((await Wishlist.findOne({ user: GUEST })).products).toHaveLength(1);
  });
});
