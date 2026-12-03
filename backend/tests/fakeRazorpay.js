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

module.exports = { makeFakeRazorpay, sign };
