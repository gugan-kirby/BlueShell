/* Unpaid Online orders close for new payment attempts after this window */
const ONLINE_PAYMENT_WINDOW_MS = 30 * 60 * 1000;
/* ...and are cancelled only this long after it, so a payment made at the deadline can still land */
const EXPIRY_GRACE_MS = 5 * 60 * 1000;

module.exports = { ONLINE_PAYMENT_WINDOW_MS, EXPIRY_GRACE_MS };
