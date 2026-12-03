const mongoose = require("mongoose");

/* Field length limits, shared with the route so both reject the same input */
const LIMITS = { name: 100, email: 254, subject: 200, message: 5000 };

const contactSchema = new mongoose.Schema(
  {
    name:    { type: String, required: true, trim: true, maxlength: LIMITS.name },
    email:   { type: String, required: true, trim: true, lowercase: true, maxlength: LIMITS.email },
    subject: { type: String, required: true, trim: true, maxlength: LIMITS.subject },
    message: { type: String, required: true, maxlength: LIMITS.message },
    user:    { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },
    status:  { type: String, default: "New", enum: ["New", "Read", "Replied", "Closed"] },
  },
  { timestamps: true }
);

const Contact = mongoose.model("Contact", contactSchema);
Contact.LIMITS = LIMITS;

module.exports = Contact;
