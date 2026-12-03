const mongoose = require("mongoose");

/* Processed Razorpay webhook deliveries, for idempotency (x-razorpay-event-id). Kept 30 days. */
const webhookEventSchema = new mongoose.Schema({
  eventId:    { type: String, required: true, unique: true },
  event:      { type: String, required: true },
  receivedAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 30 },
});

module.exports = mongoose.model("WebhookEvent", webhookEventSchema);
