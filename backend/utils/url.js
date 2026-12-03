const SCHEME   = /^[a-z][a-z0-9+.-]*:/i;
const HTTP_URL = /^https?:\/\/[^\s"'<>`\\\u0000-\u001F\u007F]+$/i;
const ENTITY   = /&(#|[a-z][a-z0-9]*;)/i; /* HTML character references decode inside href/src */
const RELATIVE = /^[\w\-./?=&%#]+$/;

/* ── Safe URL check ──
   Accepts http(s) URLs, same-site relative paths and image keys (e.g. "watch1").
   Rejects HTML entities, other schemes (javascript:, data:), protocol-relative URLs, backslashes,
   and anything containing quotes, whitespace, control characters or angle brackets. */
function isSafeUrl(value) {
  if (value === undefined || value === null || value === "") return true;
  if (typeof value !== "string") return false;
  if (ENTITY.test(value)) return false;
  if (HTTP_URL.test(value)) return true;
  return !SCHEME.test(value) && !value.startsWith("//") && RELATIVE.test(value);
}

const urlValidator = {
  validator: isSafeUrl,
  message:   (props) => `${props.path} must be an http(s) URL or a relative path`,
};

module.exports = { isSafeUrl, urlValidator };
