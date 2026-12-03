/* ── Coupons: percentage (<1) or flat amount (>=1) ── */
const COUPONS = { BLUESHELL10: 0.10, WELCOME20: 0.20, SAVE500: 500 };

const normalizeCoupon = (code) => (typeof code === "string" ? code.trim().toUpperCase() : "");

const isValidCoupon = (code) => Object.hasOwn(COUPONS, normalizeCoupon(code));

/* Discount is always derived from the current subtotal — never stored as a fixed amount */
function discountFor(code, subtotal) {
  const rule = COUPONS[normalizeCoupon(code)];
  if (!rule || subtotal <= 0) return 0;
  return Math.min(subtotal, Math.round(rule < 1 ? subtotal * rule : rule));
}

module.exports = { COUPONS, normalizeCoupon, isValidCoupon, discountFor };
