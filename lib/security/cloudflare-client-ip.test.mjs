import assert from "node:assert/strict";
import test from "node:test";

import {
  getTrustedCloudflareClientAddress,
  isCheckoutRequestBodyTooLarge,
} from "./cloudflare-client-ip.mjs";

test("uses Cloudflare's client-IP header instead of caller-supplied forwarding headers", () => {
  const headers = new Headers({
    "cf-connecting-ip": "203.0.113.8",
    "x-forwarded-for": "198.51.100.20",
    "x-vercel-forwarded-for": "192.0.2.44",
  });

  assert.equal(getTrustedCloudflareClientAddress(headers), "203.0.113.8");
});

test("spoofed forwarding headers cannot rotate a Cloudflare rate-limit identity", () => {
  const first = new Headers({
    "cf-connecting-ip": "203.0.113.8",
    "x-forwarded-for": "198.51.100.20",
  });
  const second = new Headers({
    "cf-connecting-ip": "203.0.113.8",
    "x-forwarded-for": "192.0.2.44",
    "x-vercel-forwarded-for": "192.0.2.45",
  });

  assert.equal(
    getTrustedCloudflareClientAddress(first),
    getTrustedCloudflareClientAddress(second),
  );
});

test("does not fall back to untrusted forwarding headers when Cloudflare IP is absent", () => {
  const headers = new Headers({
    "x-forwarded-for": "198.51.100.20",
    "x-vercel-forwarded-for": "192.0.2.44",
  });

  assert.equal(getTrustedCloudflareClientAddress(headers), "unknown");
});

test("normalizes IPv6 and separates different Cloudflare client addresses", () => {
  assert.equal(
    getTrustedCloudflareClientAddress(new Headers({ "cf-connecting-ip": "2001:DB8::1" })),
    "2001:db8::1",
  );
  assert.notEqual(
    getTrustedCloudflareClientAddress(new Headers({ "cf-connecting-ip": "203.0.113.8" })),
    getTrustedCloudflareClientAddress(new Headers({ "cf-connecting-ip": "203.0.113.9" })),
  );
});

test("rejects malformed or overlong Cloudflare IP header values", () => {
  assert.equal(
    getTrustedCloudflareClientAddress(new Headers({ "cf-connecting-ip": "not-an-ip!" })),
    "unknown",
  );
  assert.equal(
    getTrustedCloudflareClientAddress(new Headers({ "cf-connecting-ip": "a".repeat(46) })),
    "unknown",
  );
});

test("rejects declared request bodies larger than 32,000 bytes before reading", () => {
  assert.equal(
    isCheckoutRequestBodyTooLarge(new Headers({ "content-length": "32001" })),
    true,
  );
  assert.equal(
    isCheckoutRequestBodyTooLarge(new Headers({ "content-length": "32000" })),
    false,
  );
});

test("checks actual UTF-8 bytes when Content-Length is absent or understated", () => {
  assert.equal(
    isCheckoutRequestBodyTooLarge(new Headers(), "a".repeat(32_000)),
    false,
  );
  assert.equal(
    isCheckoutRequestBodyTooLarge(new Headers(), "a".repeat(32_001)),
    true,
  );
  assert.equal(
    isCheckoutRequestBodyTooLarge(new Headers({ "content-length": "1" }), "😀".repeat(8_001)),
    true,
  );
});
