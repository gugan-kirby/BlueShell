/* In-memory stand-in for the Razorpay SDK client used by services/razorpay.js */
const crypto = require("crypto");

function makeFakeRazorpay() {
  const orders = new Map();
  const payments = new Map();
  const refunds = [];
  let seq = 0;
  const fake = {
    orders: {
      create: jest.fn(async ({ amount, currency, receipt, notes }) => {
        const o = { id: `order_test${++seq}`, entity: "order", amount, currency, receipt, notes, status: "created" };
        orders.set(o.id, o);
        return o;
      }),
      fetchPayments: jest.fn(async (orderId) => {
        const items = [...payments.values()].filter((p) => p.order_id === orderId);
        return { entity: "collection", count: items.length, items };
      }),
    },
    payments: {
      fetch: jest.fn(async (id) => {
        const p = payments.get(id);
        if (!p) throw Object.assign(new Error("not found"), { statusCode: 400 });
        return p;
      }),
      refund: jest.fn(async (id) => {
        const r = { id: `rfnd_test${++seq}`, payment_id: id };
        refunds.push(r);
        return r;
      }),
    },
    /* test helper: register a payment Razorpay "knows" about */
    addPayment(p) {
      const full = { id: `pay_test${++seq}`, status: "captured", currency: "INR", method: "upi", ...p };
      payments.set(full.id, full);
      return full;
    },
    refunds,
  };
  return fake;
}

const sign = (secret, message) => crypto.createHmac("sha256", secret).update(message).digest("hex");

const TEST_KEYS = { RAZORPAY_KEY_ID: "rzp_test_abc123", RAZORPAY_KEY_SECRET: "ks_secret", RAZORPAY_WEBHOOK_SECRET: "wh_secret" };

/* Jest hooks for a suite that reaches services/razorpay: fake keys in process.env and a fresh
   fake client per test. Returns a getter for the current test's fake. */
function useFakeRazorpay() {
  const rzp = require("../services/razorpay");
  const saved = {};
  let fake;
  beforeEach(() => {
    for (const k of Object.keys(TEST_KEYS)) { saved[k] = process.env[k]; process.env[k] = TEST_KEYS[k]; }
    fake = makeFakeRazorpay();
    rzp.setClientForTests(fake);
  });
  afterEach(() => {
    for (const k of Object.keys(TEST_KEYS)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; }
  });
  afterAll(() => rzp.setClientForTests(null));
  return () => fake;
}

module.exports = { makeFakeRazorpay, sign, useFakeRazorpay, TEST_KEYS };
