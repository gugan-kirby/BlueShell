const mongoose = require("mongoose");

const contactSchema = new mongoose.Schema(
  {
    name:    { type: String, required: true, trim: true },
    email:   { type: String, required: true, trim: true, lowercase: true },
    subject: { type: String, required: true, trim: true },
    message: { type: String, required: true },
    user:    { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    status:  { type: String, default: "New", enum: ["New", "Read", "Replied", "Closed"] },
  },
  { timestamps: true }
);

module.exports = mongoose.model("Contact", contactSchema);
