const MAX_CHECKOUT_BODY_BYTES = 32_000;
const MAX_IP_LITERAL_LENGTH = 45;
const SAFE_IP_LITERAL = /^[0-9a-fA-F:.]+$/;

/**
 * The production storefront is served directly by its Cloudflare Worker.
 * Cloudflare supplies CF-Connecting-IP at public ingress; X-Forwarded-For
 * and X-Vercel-Forwarded-For are deliberately ignored because callers can
 * otherwise rotate the database rate-limit key.
 */
export function getTrustedCloudflareClientAddress(headers) {
  const candidate = headers.get("cf-connecting-ip")?.trim();

  if (
    !candidate ||
    candidate.length > MAX_IP_LITERAL_LENGTH ||
    !SAFE_IP_LITERAL.test(candidate) ||
    (!candidate.includes(".") && !candidate.includes(":"))
  ) {
    return "unknown";
  }

  return candidate.toLowerCase();
}

/**
 * Reject a known oversized Content-Length before consuming the body, then
 * check the actual UTF-8 byte count after reading to cover absent or false
 * Content-Length values. The database rate-limit key stores only a hash.
 */
export function isCheckoutRequestBodyTooLarge(headers, body) {
  const contentLength = headers.get("content-length");
  const declaredLength = contentLength === null ? Number.NaN : Number(contentLength);

  if (
    Number.isSafeInteger(declaredLength) &&
    declaredLength >= 0 &&
    declaredLength > MAX_CHECKOUT_BODY_BYTES
  ) {
    return true;
  }

  if (body === undefined) return false;
  return new TextEncoder().encode(body).byteLength > MAX_CHECKOUT_BODY_BYTES;
}
