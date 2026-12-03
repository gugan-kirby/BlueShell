/* The only module that talks to Razorpay. Routes and services call these functions;
   tests swap the SDK client with setClientForTests so no test touches the network. */
const crypto   = require("crypto");
const Razorpay = require("razorpay");
const config   = require("../config/env");

let client     = null;
let testClient = null;

function getClient() {
  if (testClient) return testClient;
  const { keyId, keySecret, enabled } = config.razorpay;
  if (!enabled) throw Object.assign(new Error("Razorpay is not configured"), { code: "RAZORPAY_DISABLED" });
  /* Safety net: tests must inject a fake (setClientForTests) and never reach the real gateway */
  if (process.env.NODE_ENV === "test") {
    throw Object.assign(new Error("Real Razorpay client is disabled in tests; use setClientForTests"), { code: "RAZORPAY_TEST_NO_CLIENT" });
  }
  if (!client) client = new Razorpay({ key_id: keyId, key_secret: keySecret });
  return client;
}

function setClientForTests(fake) { testClient = fake; client = null; }

/* Constant-time compare of two hex strings; false on any length/format mismatch */
function safeEqualHex(expectedHex, actual) {
  if (typeof actual !== "string" || !/^[a-f0-9]+$/i.test(actual)) return false;
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(actual, "hex");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function hmacHex(secret, message) {
  return crypto.createHmac("sha256", secret).update(message).digest("hex");
}

/* Checkout signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret).
   orderId must be the id WE stored, never the one the browser sent. */
function verifyPaymentSignature({ orderId, paymentId, signature }) {
  const { keySecret } = config.razorpay;
  if (!keySecret || typeof orderId !== "string" || typeof paymentId !== "string") return false;
  return safeEqualHex(hmacHex(keySecret, `${orderId}|${paymentId}`), signature);
}

/* Webhook signature: HMAC_SHA256(raw request body, webhook secret). rawBody must be the exact bytes. */
function verifyWebhookSignature(rawBody, signature) {
  const { webhookSecret } = config.razorpay;
  if (!webhookSecret || !Buffer.isBuffer(rawBody)) return false;
  return safeEqualHex(hmacHex(webhookSecret, rawBody), signature);
}

async function createOrder({ amountPaise, receipt, notes }) {
  return getClient().orders.create({ amount: amountPaise, currency: "INR", receipt, notes });
}
async function fetchPayment(paymentId)  { return getClient().payments.fetch(paymentId); }
/* All payment attempts on a Razorpay order: { entity: "collection", count, items: [...] } */
async function fetchOrderPayments(razorpayOrderId) { return getClient().orders.fetchPayments(razorpayOrderId); }
async function refundPayment(paymentId) { return getClient().payments.refund(paymentId, {}); }

module.exports = {
  createOrder, fetchPayment, fetchOrderPayments, refundPayment,
  verifyPaymentSignature, verifyWebhookSignature,
  setClientForTests,
};
