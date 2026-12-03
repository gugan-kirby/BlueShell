/* Linear-time email shape check (no overlapping groups); length checked first */
const EMAIL_MAX = 254;
const EMAIL_RE  = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

const isEmail = (value) => typeof value === "string" && value.length <= EMAIL_MAX && EMAIL_RE.test(value);

module.exports = { EMAIL_MAX, EMAIL_RE, isEmail };
