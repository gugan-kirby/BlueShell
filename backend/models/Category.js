const mongoose         = require("mongoose");
const { urlValidator } = require("../utils/url");

const categorySchema = new mongoose.Schema(
  {
    name:        { type: String, required: true, unique: true, trim: true },
    description: { type: String, default: "" },
    image:       { type: String, default: "", validate: urlValidator },
    status:      { type: String, enum: ["Active", "Disabled"], default: "Active" },
    displayOrder:{ type: Number, default: 0 },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Category", categorySchema);
