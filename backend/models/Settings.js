const mongoose = require("mongoose");

const settingsSchema = new mongoose.Schema(
  {
    key:   { type: String, required: true, unique: true, default: "store" },
    value: { type: mongoose.Schema.Types.Mixed, default: {} },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Settings", settingsSchema);
