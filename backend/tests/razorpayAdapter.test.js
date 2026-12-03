const config = require("../config/env");
const rzp    = require("../services/razorpay");
const { sign } = require("./fakeRazorpay");

const KEYS = { RAZORPAY_KEY_ID: "rzp_test_abc123", RAZORPAY_KEY_SECRET: "ks_secret", RAZORPAY_WEBHOOK_SECRET: "wh_secret" };
const saved = {};
beforeEach(() => { for (const k of Object.keys(KEYS)) { saved[k] = process.env[k]; process.env[k] = KEYS[k]; } });
afterEach(() => { for (const k of Object.keys(KEYS)) { if (saved[k] === undefined) delete process.env[k]; else process.env[k] = saved[k]; } });

describe("config.razorpay", () => {
  test("enabled with both keys", () => expect(config.razorpay.enabled).toBe(true));
  test("disabled with neither key", () => {
    delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET;
    expect(config.razorpay.enabled).toBe(false);
  });
  test("one key without the other throws", () => {
    delete process.env.RAZORPAY_KEY_SECRET;
    expect(() => config.razorpay).toThrow(/both/);
  });
  test("bad key id prefix throws", () => {
    process.env.RAZORPAY_KEY_ID = "pk_live_x";
    expect(() => config.razorpay).toThrow(/rzp_test_/);
  });
  test("validate() fails fast on a half-configured Razorpay", () => {
    delete process.env.RAZORPAY_KEY_ID;
    expect(() => config.validate()).toThrow(/both/);
  });
});

describe("verifyPaymentSignature", () => {
  const good = sign("ks_secret", "order_1|pay_1");
  test("accepts the correct signature", () =>
    expect(rzp.verifyPaymentSignature({ orderId: "order_1", paymentId: "pay_1", signature: good })).toBe(true));
  test.each([
    ["tampered", { orderId: "order_1", paymentId: "pay_2", signature: good }],
    ["wrong length", { orderId: "order_1", paymentId: "pay_1", signature: good.slice(0, 10) }],
    ["non-hex", { orderId: "order_1", paymentId: "pay_1", signature: "zz" + good.slice(2) }],
    ["object signature", { orderId: "order_1", paymentId: "pay_1", signature: { $ne: 1 } }],
    ["missing order id", { orderId: undefined, paymentId: "pay_1", signature: good }],
  ])("rejects %s", (_l, args) => expect(rzp.verifyPaymentSignature(args)).toBe(false));
  test("rejects when Razorpay is not configured", () => {
    delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET;
    expect(rzp.verifyPaymentSignature({ orderId: "order_1", paymentId: "pay_1", signature: good })).toBe(false);
  });
});

describe("verifyWebhookSignature", () => {
  const body = Buffer.from('{"event":"payment.captured"}');
  test("accepts HMAC of the raw body", () =>
    expect(rzp.verifyWebhookSignature(body, sign("wh_secret", body))).toBe(true));
  test("rejects a re-serialised body", () =>
    expect(rzp.verifyWebhookSignature(Buffer.from('{ "event": "payment.captured" }'), sign("wh_secret", body))).toBe(false));
  test("rejects a parsed (non-Buffer) body", () =>
    expect(rzp.verifyWebhookSignature({ event: "payment.captured" }, sign("wh_secret", body))).toBe(false));
  test("rejects a missing signature", () =>
    expect(rzp.verifyWebhookSignature(body, undefined)).toBe(false));
  test("rejects when no webhook secret is configured", () => {
    delete process.env.RAZORPAY_WEBHOOK_SECRET;
    expect(rzp.verifyWebhookSignature(body, sign("wh_secret", body))).toBe(false);
  });
});

describe("gateway calls", () => {
  test("without keys or a test client, calls fail with RAZORPAY_DISABLED and no network", async () => {
    delete process.env.RAZORPAY_KEY_ID; delete process.env.RAZORPAY_KEY_SECRET;
    rzp.setClientForTests(null);
    await expect(rzp.createOrder({ amountPaise: 100, receipt: "r" })).rejects.toMatchObject({ code: "RAZORPAY_DISABLED" });
  });

  test("with real keys but no test client, tests never build a real Razorpay client", async () => {
    rzp.setClientForTests(null);
    expect(process.env.NODE_ENV).toBe("test");
    for (const call of [
      () => rzp.createOrder({ amountPaise: 100, receipt: "r" }),
      () => rzp.fetchPayment("pay_1"),
      () => rzp.fetchOrderPayments("order_1"),
      () => rzp.refundPayment("pay_1"),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: "RAZORPAY_TEST_NO_CLIENT" });
    }
  });

  test("calls go to the injected client", async () => {
    const { makeFakeRazorpay } = require("./fakeRazorpay");
    const fake = makeFakeRazorpay();
    rzp.setClientForTests(fake);
    const p = fake.addPayment({ order_id: "order_9", amount: 100 });
    expect((await rzp.fetchOrderPayments("order_9")).items).toEqual([p]);
    expect(fake.orders.fetchPayments).toHaveBeenCalledWith("order_9");
    rzp.setClientForTests(null);
  });
});
