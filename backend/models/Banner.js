const mongoose         = require("mongoose");
const { urlValidator } = require("../utils/url");

const bannerSchema = new mongoose.Schema(
  {
    title:        { type: String, required: true, trim: true },
    subtitle:     { type: String, default: "" },
    description:  { type: String, default: "" },
    image:        { type: String, required: true, validate: urlValidator },
    buttonText:   { type: String, default: "Shop Now" },
    buttonUrl:    { type: String, default: "shop.html", validate: urlValidator },
    status:       { type: String, enum: ["Active", "Disabled"], default: "Active" },
    displayOrder: { type: Number, default: 0 },
  },
  { timestamps: true }
);

bannerSchema.index({ displayOrder: 1 });

module.exports = mongoose.model("Banner", bannerSchema);
