# Payments

BlueShell takes two payment methods at checkout: **Pay online** (Razorpay Standard Checkout) and **Cash on Delivery**. The old simulated UPI, Card and NetBanking methods are no longer accepted for new orders, but existing orders that used them still display correctly.

Design and trade-offs: [specs/2026-12-03-razorpay-design.md](superpowers/specs/2026-12-03-razorpay-design.md).

## Configuration

Set these in `backend/.env`:

| Variable | Required | Notes |
|---|---|---|
| `RAZORPAY_KEY_ID` | for online pay | `rzp_test_…` or `rzp_live_…`. |
| `RAZORPAY_KEY_SECRET` | for online pay | Set both keys or neither. With only one of them set, the server refuses to start. |
| `RAZORPAY_WEBHOOK_SECRET` | recommended | A random string of your choice. Enter the same value in the Razorpay dashboard. When it is empty, webhooks are rejected and payments are confirmed only by the browser callback and the expiry sweep. |

If both keys are empty, Pay online is hidden at checkout and `POST /api/orders` rejects `Online` with 503. COD keeps working.

## Flow

1. **Create the order.** The customer places an order with `paymentMethod: "Online"`. The server creates the Order with `paymentStatus: "Pending"` and `paymentExpiresAt` set 30 minutes ahead, then clears the cart.
2. **Open Checkout.** The browser calls `POST /api/payments/razorpay/order`. The server creates a Razorpay order whose amount, in paise, is taken from the DB and never from the client. The browser then opens Checkout.js.
3. **Confirm the payment.** On success the browser posts the handler response to `POST /api/payments/razorpay/verify`. The server:
   - checks the HMAC signature against the Razorpay order ID it stored;
   - fetches the payment from Razorpay;
   - checks the amount, currency and status;
   - marks the order paid with a conditional, atomic update.

   The response is:
   - `200 Payment successful`: the order is Confirmed.
   - `202 Payment processing`: the payment is authorized but not yet captured. The webhook or the sweep will finish it.
   - `409`: the order had already expired, and the payment is or will be refunded.
4. **Webhook.** `POST /api/payments/razorpay/webhook` handles `payment.captured`, `order.paid` and `payment.failed`.
   - It reads the raw body and checks `X-Razorpay-Signature`.
   - It deduplicates on `x-razorpay-event-id` through the `WebhookEvent` collection, which keeps entries for 30 days.
   - It runs the same `markPaid` logic as the verify route, so the webhook and the browser callback can arrive in either order.
5. **Retry or expiry.** An unpaid order stays in Orders with a **Pay now** button until its window closes.
   - A sweep runs every 60 seconds. It looks for Pending online orders whose window, plus a 5-minute grace period, has passed.
   - For each one it asks Razorpay for captured payments first. A captured payment marks the order paid.
   - Otherwise the sweep cancels the order (`paymentStatus: "Failed"`) and puts the items back in the cart.
6. **Late payments.** A payment that arrives after the order was cancelled, or a second payment for an order that is already paid, is refunded automatically.
   - Every refund is recorded in `Payment.refunds[]`.
   - A claim on `refundedPaymentIds` makes sure the same payment is never refunded twice.
   - The payment that won the order (`Order.razorpayPaymentId`) is never refunded.

## Admin rules

- A Razorpay payment's status can only be set to `Failed` or `Refunded` by hand. `Success`, `Pending` and `Processing` come only from Razorpay.
- An unpaid online order can only be moved to `Cancelled`; anything else returns `409 Online order is not paid`. A cancelled order cannot be changed.
- Marking a payment `Refunded` in the admin panel only records the status. Issue the actual refund from the Razorpay dashboard.

## Testing in test mode

Use test keys (`rzp_test_…`). Razorpay test credentials:

| Method | Success | Failure |
|---|---|---|
| UPI | `success@razorpay` | `failure@razorpay` |
| Card | `4100 2800 0000 1007`, any future expiry, any CVV | `4100 2800 0006 0003` |

Webhooks need a public HTTPS URL that reaches the Express API, not the static Cloudflare frontend. The path must be `/api/payments/razorpay/webhook`.

For local testing, tunnel port 5000 with zrok. Razorpay blocks ngrok and loca.lt URLs. In the dashboard, under **Settings → Webhooks**:
- set the URL to `https://<tunnel>/api/payments/razorpay/webhook`;
- set the secret to `RAZORPAY_WEBHOOK_SECRET`;
- select the events `payment.captured`, `payment.failed` and `order.paid`.

The test-mode OTP is `754081`.

The automated suite never calls Razorpay: `backend/tests/fakeRazorpay.js` replaces the client, and the adapter refuses to build a real client when `NODE_ENV=test`.

## Going live

- Generate live keys and a new webhook secret; never reuse test keys that were shared anywhere.
- Host the API behind HTTPS and register the live webhook.
- Leave auto-capture on (the Razorpay default). The 202 path and the sweep cover delayed captures.
