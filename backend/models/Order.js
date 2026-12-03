const mongoose = require("mongoose");

const orderItemSchema = new mongoose.Schema({
  product:  { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
  name:     { type: String, required: true },
  image:    { type: String },
  price:    { type: Number, required: true },
  quantity: { type: Number, required: true, min: 1 },
});

const orderSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    orderItems: [orderItemSchema],
    shippingAddress: {
      name:    { type: String, required: true },
      phone:   { type: String, required: true },
      street:  { type: String, required: true },
      city:    { type: String, required: true },
      state:   { type: String, required: true },
      pincode: { type: String, required: true },
    },
    /* New orders are COD or Online; UPI/Card/NetBanking remain for orders placed before Razorpay */
    paymentMethod:  { type: String, required: true, enum: ["COD", "Online", "UPI", "Card", "NetBanking"] },
    /* Online orders only: when an unpaid order is auto-cancelled */
    paymentExpiresAt: { type: Date, default: null, index: true },
    /* Online orders only: the Razorpay payment that paid this order, written in the same atomic update */
    razorpayPaymentId: { type: String, default: null },
    paymentStatus:  {
      type: String,
      default: "Pending",
      enum: ["Pending", "Success", "Failed", "Refunded"],
    },
    itemsPrice:     { type: Number, required: true },
    deliveryFee:    { type: Number, default: 0 },
    discountAmount: { type: Number, default: 0 },
    totalPrice:     { type: Number, required: true },
    coupon:         { type: String, default: null },
    status: {
      type: String,
      default: "Pending",
      enum: ["Pending", "Confirmed", "Processing", "Shipped", "Out for Delivery", "Delivered", "Cancelled"],
    },
    deliveredAt: { type: Date },
    cancelledAt: { type: Date },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Order", orderSchema);
