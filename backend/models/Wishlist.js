const mongoose = require("mongoose");

const wishlistSchema = new mongoose.Schema(
  {
    /* Simple string identifier — works for logged-in users and guests */
    user:     { type: String, required: true, unique: true },
    products: [{ type: mongoose.Schema.Types.ObjectId, ref: "Product" }],
  },
  { timestamps: true }
);

module.exports = mongoose.model("Wishlist", wishlistSchema);
