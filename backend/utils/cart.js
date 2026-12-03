const Cart = require("../models/Cart");

/* ── Restore a claimed cart ──
   Merges into any cart the user created meanwhile: the newer cart's quantities win on
   overlap, the coupon is carried over only if the newer cart has none, and retries are
   bounded (a cart that vanishes mid-merge is re-created). Never throws. */
async function restoreCart(snapshot) {
  if (!snapshot.items.length) return;
  try {
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await Cart.create(snapshot);
        return;
      } catch (err) {
        if (err.code !== 11000) throw err;
      }
      for (const item of snapshot.items) {
        await Cart.updateOne({ user: snapshot.user, "items.product": { $ne: item.product } }, { $push: { items: item } });
      }
      if (snapshot.coupon) {
        await Cart.updateOne({ user: snapshot.user, coupon: { $in: [null, ""] } }, { $set: { coupon: snapshot.coupon } });
      }
      if (await Cart.exists({ user: snapshot.user })) return;
    }
    console.error("restoreCart: gave up for user", snapshot.user);
  } catch (err) {
    console.error("restoreCart failed:", err);
  }
}

/* Put an order's items back into its owner's cart (used when an unpaid order expires) */
async function restoreOrderItemsToCart(order) {
  await restoreCart({
    user:   String(order.user),
    coupon: order.coupon || null,
    items:  order.orderItems.map((i) => ({ product: i.product, quantity: i.quantity, price: i.price })),
  });
}

module.exports = { restoreCart, restoreOrderItemsToCart };
