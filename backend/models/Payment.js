const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    user:          { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    order:         { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    paymentMethod: { type: String, required: true, enum: ["COD", "Online", "UPI", "Card", "NetBanking", "Wallet"] },
    amount:        { type: Number, required: true },
    currency:      { type: String, default: "INR" },
    status: {
      type: String,
      default: "Pending",
      enum: ["Pending", "Processing", "Success", "Failed", "Refunded"],
    },
    transactionId: { type: String, default: null },
    paymentDetails: {
      upiId:      { type: String, default: null },
      cardLast4:  { type: String, default: null },
      bankName:   { type: String, default: null },
      walletName: { type: String, default: null },
    },
    billingAddress: {
      name:    { type: String },
      phone:   { type: String },
      street:  { type: String },
      city:    { type: String },
      state:   { type: String },
      pincode: { type: String },
    },
    paidAt: { type: Date },

    /* ── Razorpay (Online orders) ──
       The two Razorpay ids default to undefined, not null: the sparse unique indexes
       below skip documents where the field is absent, but would collide on null. */
    provider:          { type: String, enum: ["razorpay", null], default: null },
    razorpayOrderId:   { type: String, default: undefined },
    razorpayPaymentId: { type: String, default: undefined },
    method:            { type: String, default: null },   /* method Razorpay reports: upi, card, netbanking, wallet */
    failureReason:     { type: String, default: null },
    refundId:          { type: String, default: null },
    /* Razorpay payment ids already refunded (or being refunded) for this order: stops double refunds */
    refundedPaymentIds: { type: [String], default: [] },
    /* Every refund issued against this order's Razorpay payments (late payments and extra charges) */
    refunds: {
      type: [{ _id: false, paymentId: String, refundId: String, at: Date }],
      default: [],
    },
  },
  { timestamps: true }
);

paymentSchema.index({ razorpayOrderId: 1 },   { unique: true, sparse: true });
paymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });

module.exports = mongoose.model("Payment", paymentSchema);
