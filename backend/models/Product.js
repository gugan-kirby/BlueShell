const mongoose         = require("mongoose");
const { urlValidator } = require("../utils/url");

const productSchema = new mongoose.Schema(
  {
    name:        { type: String, required: true, trim: true },
    description: { type: String, default: "" },
    category:    { type: String, required: true, trim: true },
    brand:       { type: String, default: "BlueShell", trim: true },
    price:       { type: Number, required: true, min: 0 },
    oldPrice:    { type: Number, default: 0 },
    discount:    { type: Number, default: 0 },
    rating:      { type: Number, default: 0, min: 0, max: 5 },
    reviews:     { type: Number, default: 0 },
    image:       { type: String, required: true, validate: urlValidator },
    badge:       { type: String, default: "" },
    stock:       { type: Number, default: 100 },
    status:      { type: String, enum: ["Active", "Disabled"], default: "Active" },
  },
  { timestamps: true }
);

productSchema.index({ category: 1 });
productSchema.index({ name: "text" });

module.exports = mongoose.model("Product", productSchema);
