# Razorpay Payments

- Date: 2026-12-03
- Status: Approved
- Mode: Razorpay **test mode** first; live mode is a key swap

## Problem

Checkout simulates payments. Orders placed with UPI, Card or NetBanking are stored as `paymentStatus: "Success"` with a made-up `TXN…` id, and no money moves. Only COD is honest.

## Goals

- Real online payments through Razorpay Standard Checkout (one popup offering UPI, cards, net banking and wallets), plus COD.
- The server decides the amount. No order is marked paid unless Razorpay confirms it: a verified signature **and** a fetched payment with a matching amount, currency and order.
- Correct when the browser never comes back (tab closed, network drop). Webhooks are the backstop.
- Idempotent everywhere. Repeated verify calls, webhook retries and duplicate events never double-apply.
- Unpaid orders don't linger. A 30-minute payment window is followed by auto-cancel, and the items go back to the cart.
- If a payment lands after its order was auto-cancelled, it is refunded automatically.
- If the Razorpay keys are not configured, online payment is disabled cleanly and COD still works.

## Non-goals

- Stock reservation or decrement. This is an existing gap, tracked in `docs/follow-ups.md`.
- Partial refunds, admin-initiated refunds, saved cards, subscriptions and EMI.
- Live-mode go-live tasks (KYC, live keys). These are documented, not built.

## Decisions (from brainstorming)

- Checkout shows **Pay online** and **Cash on Delivery**. New orders accept `paymentMethod` of `"Online"` or `"COD"` only. The values `UPI`, `Card`, `NetBanking` and `Wallet` stay in the enums for existing data, but new orders are rejected with 400.
- If the popup is closed or a payment fails, the order is kept as awaiting payment, with a **Pay now** retry in Orders.

## Flow

```
Browser                       BlueShell API                          Razorpay
POST /api/orders {Online} ──► Order(status Pending, paymentStatus Pending,
                               paymentExpiresAt = now+30m) + Payment(Pending)
POST /razorpay/order ───────► amount = order.totalPrice*100 (from DB) ──────► orders.create
                     ◄─────── { keyId, razorpayOrderId, amount, currency, prefill }
Checkout.js popup ──────────────────────────────────────────────────────────► pay
handler(ids, signature) ────► POST /razorpay/verify
                               1 HMAC(stored rzpOrderId|paymentId, key_secret), timing-safe
                               2 payments.fetch(paymentId) ─────────────────► status/amount/order_id
                               3 markPaid (atomic, once)
                     ◄─────── { order }
                                                    webhook ◄────────────────── payment.captured /
                               raw-body HMAC(webhook_secret), dedupe event id     order.paid /
                               → markPaid / markAttemptFailed / refund-if-late   payment.failed
```

## Backend

### Configuration (`config/env.js`)

Three optional variables: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`.

- `config.razorpay` returns `{ keyId, keySecret, webhookSecret, enabled }`.
- `enabled` is true only when the key ID and key secret are both set.
- `validate()` throws in two cases: a key ID is set that doesn't start with `rzp_test_` or `rzp_live_`, or exactly one of the key ID and key secret is set.
- The webhook route returns 503 when `webhookSecret` is unset.

### Gateway adapter (`services/razorpay.js`)

This is the only module that talks to Razorpay, through the `razorpay` npm package (2.9.x).

| Function | Purpose |
|---|---|
| `createOrder({ amountPaise, receipt, notes })` | Create a Razorpay order |
| `fetchPayment(paymentId)` | Fetch a payment |
| `refundPayment(paymentId)` | Full refund |
| `verifyPaymentSignature({ orderId, paymentId, signature })` | HMAC-SHA256 over `orderId + "\|" + paymentId` with `keySecret`; `crypto.timingSafeEqual` on equal-length buffers |
| `verifyWebhookSignature(rawBody, signature)` | HMAC-SHA256 of the raw body with `webhookSecret`; timing-safe |
| `setClientForTests(fake)` | Lets Jest swap the SDK client. No test makes network calls. |

### Models

**Order**
- `paymentMethod` enum gains `"Online"`.
- New field `paymentExpiresAt: Date`, set only for unpaid Online orders.

**Payment**
- `paymentMethod` enum gains `"Online"`.
- New fields:
  - `provider` (`"razorpay"` or null)
  - `razorpayOrderId` (unique, sparse)
  - `razorpayPaymentId` (unique, sparse)
  - `method` (the method Razorpay reports, e.g. `upi` or `card`)
  - `failureReason`
  - `refundId`

**WebhookEvent** (new)
- `eventId` (unique), `event`, `receivedAt`.
- TTL index: 30 days.

### State machine (`services/orderPayments.js`)

All transitions are conditional single-document updates (`findOneAndUpdate` with a status precondition), so concurrent verify and webhook calls apply at most once.

**`markPaid(order, rzpPayment)`**
1. Require `rzpPayment.status === "captured"`, `amount === order.totalPrice * 100`, `currency === "INR"`, and `order_id === payment.razorpayOrderId`.
2. Conditional update on `{ _id, paymentStatus: "Pending", status: { $ne: "Cancelled" } }`. It sets paymentStatus to Success, status to Confirmed and unsets `paymentExpiresAt`.
3. Update the Payment to Success with `razorpayPaymentId`, `method` and `paidAt`.
4. If the order was already paid by the same payment ID, this is a no-op success.
5. If the order is Cancelled, call `refundLatePayment`.

**`refundLatePayment(order, rzpPayment)`**
- Claim the refund first: a conditional update to Payment.status `Refunded` from not-Refunded.
- Then call `refundPayment`.
- If the refund call fails, log it and revert the claim, so the next webhook retry tries again.

**`markAttemptFailed(order, rzpPayment)`**
- Record `failureReason` on the Payment, but only while it is still Pending.
- The order stays retryable until it expires.

**`expireUnpaidOrders(now)`**
- Finds Online orders with paymentStatus Pending, status not Cancelled, and `paymentExpiresAt <= now`.
- Each one is cancelled through a conditional update: `cancelledAt` is set, paymentStatus and the Payment become Failed, and `failureReason` is set to "Payment window expired".
- The order's items go back into the user's cart through the shared `restoreCart`, which moves from `orderRoutes.js` to `utils/cart.js`.

**When expiry runs**
- Every 60 seconds from `server.js` (`setInterval(...).unref()`; never in tests).
- Lazily for the single order being touched, before `/razorpay/order` and `/razorpay/verify`.

### Routes (`routes/razorpayRoutes.js`, mounted at `/api/payments/razorpay`)

| Route | Auth | Behaviour |
|---|---|---|
| `GET /config` | public | `{ enabled, keyId }`. `keyId` is null when disabled. |
| `POST /order` `{ orderId }` | owner | Order must be Online, paymentStatus Pending, not Cancelled and not expired (expired gives 409). Reuses `payment.razorpayOrderId` if one exists. Otherwise it calls `createOrder` with `receipt` = order id (24 characters) and `notes.orderId`, then stores the Razorpay order ID on the Payment. Returns `{ keyId, razorpayOrderId, amount, currency, name: "BlueShell", prefill: { name, email, contact } }`. Returns 503 when disabled. |
| `POST /verify` `{ orderId, razorpay_order_id, razorpay_payment_id, razorpay_signature }` | owner | All fields must be strings. `razorpay_order_id` must equal the **stored** ID, otherwise 400. The signature is verified (400 on failure). Then `fetchPayment` and `markPaid` run. Status `authorized` gives 202 "Payment processing". A mismatch gives 400, and the order stays Pending. A late payment gives 409 with the message "Order expired; payment refunded". Success returns 200 with the order. |
| `POST /webhook` | Razorpay signature | Mounted with `express.raw({ type: "application/json", limit: "1mb" })` **before** `express.json()` in `app.js`. Missing or invalid signature: 400. Any already-seen `x-razorpay-event-id`: 200, no-op. `payment.captured` and `order.paid` look up the Payment by Razorpay order ID and run `markPaid`, using the payment entity from the payload re-fetched with `fetchPayment`. `payment.failed` runs `markAttemptFailed`. Unknown events: 200. Unknown order: 200 and logged. The event ID is stored **after** handling succeeds; a handler error returns 500 so Razorpay retries. |

### Changes to existing routes

- **`POST /api/orders`**
  - Accepts only `COD` and `Online`. Legacy methods get 400.
  - Online creates the order with `paymentStatus` Pending, `paymentExpiresAt` set to 30 minutes from now, and a Payment with status Pending and `provider` set to `"razorpay"`.
  - The simulated `TXN…` success path is removed.
- **`POST /api/payments`** (details attach): rejects `Online` with 400 ("Online payments are confirmed by Razorpay").
- **Admin payment `status` and `verify`:** for `provider: "razorpay"` payments, setting Success or Pending manually is refused with 409. Failed and Refunded stay allowed. Refunded only records state and does not call Razorpay. COD is unchanged.
- **Order cancel by the owner:** if the order is Online and already paid, cancellation is refused for now (400 "Contact support to cancel a paid order"). Refund-on-cancel is out of scope.
- **Route inventory test:** add the four routes.
  - `config` and `webhook` are public. The webhook is protected by its signature, so add a guard tag or an allowlist entry.
  - `order` and `verify` require the user to be signed in and to own the order.

## Frontend

### Checkout (`account.html` and `account.js`)

- The payment cards become **Pay online** (smartphone and card icons, "UPI, cards, net banking, wallets") and **Cash on Delivery**.
- The online card is hidden when `GET /config` reports disabled.

**Pay online flow**
1. `apiCreateOrder(address, "Online")`.
2. `payOrderOnline(order)`:
   - Lazy-load `https://checkout.razorpay.com/v1/checkout.js`, once.
   - `POST /razorpay/order`.
   - `new Razorpay({ key, amount, currency, name, order_id, prefill, theme: { color: "#1c1917" }, handler, modal: { ondismiss } })`.
   - Register `rzp.on("payment.failed")` and call `open()`.
3. `handler` calls `POST /razorpay/verify`. 200 shows the confirmation. 202 shows "Payment processing" and links to Orders.
4. Dismiss or failure shows a toast ("Payment not completed. You can retry from Orders.") and switches to the Orders tab.

**Orders tab**
- Online orders with paymentStatus Pending that aren't Cancelled show a warning badge "Awaiting payment" and the text "Pay within N min".
- A **Pay now** button runs `payOrderOnline(order)`.

**Other screens**
- Invoice and tracking show "Paid online (UPI/Card/…)" when `method` is known.
- The admin dashboard shows the method `Online` with a Razorpay payment ID column, and hides the manual "Success" option for Razorpay payments.

## Security

- `key_secret` and `webhookSecret` never leave the server; the browser only receives `keyId`.
- Amounts always come from the DB. The client-supplied `razorpay_order_id` is only compared against the stored one.
- Signature comparisons are timing-safe.
- The webhook uses the raw body, and its route is excluded from JSON parsing.
- No secrets in logs: log the Razorpay IDs only.
- Verify and order creation reuse the existing ownership helpers, so a foreign order gives 404.

## Testing

**Jest**, with the fake gateway client injected via `setClientForTests` and no network:
- signature helpers: valid, tampered, wrong length;
- `/order`: ownership, disabled 503, reuse of an existing Razorpay order, COD and paid rejected, expired 409;
- `/verify`: bad signature, mismatched stored order ID, amount mismatch, `authorized` gives 202, success is idempotent, a late payment is refunded;
- webhook: bad signature 400, replayed event ID applied once, `payment.failed`, unknown event, missing secret 503;
- `expireUnpaidOrders`: cancels, restores the cart, and leaves paid and COD orders alone;
- the order route rejects legacy methods;
- admin cannot mark Razorpay payments Success;
- update existing tests that placed UPI/Card orders to use `Online`/`COD`.

**Browser**
- The scratch server runs in a "fake gateway" mode. A fake client returns captured payments and `window.Razorpay` is stubbed in Playwright.
- Flows covered: pay online, dismiss then Pay now, expiry display, COD unaffected, admin view.

**Manual with real test keys** (the user adds them to `backend/.env`):
- UPI `success@razorpay` and `failure@razorpay`;
- card `4100 2800 0000 1007`;
- failure card `4100 2800 0006 0003`.

## Docs

- `docs/payments.md`:
  - the flow;
  - env vars;
  - how to get test keys;
  - webhook setup: URL `/api/payments/razorpay/webhook`; events `payment.captured`, `payment.failed`, `order.paid`; a public tunnel such as zrok for local testing; the test-mode OTP note;
  - the test credentials;
  - the go-live checklist.
- README: add the env vars to the table.
- `.env.example`: placeholders.
