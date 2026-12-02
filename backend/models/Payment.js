const mongoose = require("mongoose");

const paymentSchema = new mongoose.Schema(
  {
    user:          { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    order:         { type: mongoose.Schema.Types.ObjectId, ref: "Order", required: true },
    paymentMethod: { type: String, required: true, enum: ["COD", "UPI", "Card", "NetBanking", "Wallet"] },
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
  },
  { timestamps: true }
);

module.exports = mongoose.model("Payment", paymentSchema);
