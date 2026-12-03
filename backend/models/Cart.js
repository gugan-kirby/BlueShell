const mongoose        = require("mongoose");
const { discountFor } = require("../utils/pricing");

const cartItemSchema = new mongoose.Schema({
  product:  { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  quantity: { type: Number, required: true, min: 1, max: 99, default: 1, validate: Number.isInteger },
  price:    { type: Number, required: true },
});

const cartSchema = new mongoose.Schema(
  {
    /* Simple string identifier — works for logged-in users and guests */
    user:           { type: String, required: true, unique: true },
    items:          [cartItemSchema],
    coupon:         { type: String, default: null },
    discountAmount: { type: Number, default: 0 }, /* legacy — no longer written; discount is computed from coupon */
  },
  { timestamps: true }
);

cartSchema.virtual("subtotal").get(function () {
  return this.items.reduce((sum, item) => sum + item.price * item.quantity, 0);
});

cartSchema.virtual("total").get(function () {
  return Math.max(0, this.subtotal - discountFor(this.coupon, this.subtotal));
});

cartSchema.set("toJSON", {
  virtuals: true,
  transform: (_doc, ret) => { delete ret.discountAmount; return ret; },
});

module.exports = mongoose.model("Cart", cartSchema);
