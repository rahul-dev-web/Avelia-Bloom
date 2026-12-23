# Phase 5 — checkout and payment verification matrix

**Status:** Test plan only. These tests have not been run against Postgres or a connected Supabase project. They become executable acceptance tests when the backend is provisioned and the server-side checkout implementation exists.

## Required test environment

- Avelia's own local Supabase/Postgres project created only when the owner authorises backend activation.
- Phase 4 base schema and Phase 5 schema additions converted into real CLI migrations and applied locally.
- A small, explicitly marked test catalogue that is not committed as production seed data.
- Test-only UPI profile, storage bucket and PIN rules. Never use the owner's real UPI credentials or real customer PII in automated tests.
- Browser test environment with a real server runtime. Do not use an in-memory process-global order store as a production substitute.

## Checkout transaction tests

| Case | Expected result |
| --- | --- |
| Valid request with current active product and variant | One pending-payment order, immutable item snapshot, pending payment, reservation and completed idempotency record in one transaction |
| Same idempotency key and same normalized payload, sequential retry | Same order returned; no duplicate order/payment/reservation |
| Same key and same payload, concurrent requests | Database uniqueness/locking serializes requests; only one order is created |
| Same key with a changed normalized payload | HTTP 409; no second order |
| Invalid UUID, unknown field, zero/negative/fractional/over-limit quantity | HTTP 400; no write |
| Client sends forged price, total, stock, product name or shipping value | Values ignored; server reads authoritative rows |
| Product archived, variant inactive, or price missing | HTTP 409; no order |
| Two checkouts compete for the final unit | At most one reservation succeeds; no negative stock |
| Tracked stock insufficient | HTTP 409; all order/payment/reservation writes roll back |
| Made-to-order/untracked variant | Follows an explicit owner-approved inventory rule; never inferred from client |
| PIN missing, malformed, missing rule, inactive rule or out-of-window rule | HTTP 422; no order |
| Shipping rule exists but is not serviceable | HTTP 422; no order |
| Shipping fee/free-shipping threshold changes after cart creation | Server recalculates; client values are ignored |
| Database transaction fails mid-write | Full rollback; retry with same key is safe |

## Payment tests

| Case | Expected result |
| --- | --- |
| UPI profile missing, disabled or not owner-verified | Checkout/payment instructions remain unavailable |
| Verified profile active | Server returns only approved payee details and a short-lived QR asset URL |
| Empty/overlong/malformed UTR | Rejected server-side; no payment state change |
| Duplicate normalized UTR in the same reference scope | Database uniqueness rejects the duplicate |
| Customer submits UTR or proof | Payment becomes submitted, never verified |
| Proof upload | Private bucket only; content type/size/extension limits, random object key and short-lived upload authorization enforced |
| Admin approves/rejects payment | Verified Supabase Auth + store_admins role required; payment and order state change atomically; immutable audit entry written |
| Non-admin or anonymous direct Data API request | Denied, regardless of UI visibility |

## Tracking, privacy and abuse tests

| Case | Expected result |
| --- | --- |
| Valid, active, unexpired tracking token | Minimal order status and shipment timeline only |
| Unknown, expired or revoked token | Generic not-found response; do not disclose whether an order exists |
| Rotated token | Previous token rejected; new raw token shown only once |
| Public tracking response | Never includes name, phone, email, full address, UTR, proof path, internal UUID or admin notes |
| Anonymous direct reads of orders/payments/reservations/UPI settings | Denied by grants/RLS |
| Checkout rate limit exceeded | HTTP 429 and no order writes |
| Malformed origin/CSRF request where cookies are used | Rejected under the selected origin/CSRF policy |
| Logs and error responses | No raw address, phone, email, UTR, tracking token, proof path, secret or SQL stack trace |

## Exit criteria

Phase 5 can be called **production-ready** only after all of the following are evidenced:

- [ ] Actual Supabase CLI migration generated from the reviewed drafts.
- [ ] Phase 4 and Phase 5 SQL applied and tested on a local Supabase/Postgres instance.
- [ ] Server-side checkout endpoint implemented with authoritative pricing, stock and shipping validation.
- [ ] Transaction, rollback, idempotency, concurrency and reservation-expiry tests pass.
- [ ] Owner-approved PIN/serviceability/rate rules exist; missing rules fail closed.
- [ ] Owner supplies exact UPI ID and QR, verifies the payee, and chooses manual verification or a gateway.
- [ ] Payment submission and admin verify/reject workflow are implemented and tested.
- [ ] Proof storage is private and tested; retention/deletion policy is defined.
- [ ] Public tracking token issuance, rotation, expiry and revocation are implemented and tested.
- [ ] Rate limits, CSRF/origin controls and privacy-safe logs are tested.
- [ ] Owner-approved product/variant records exist and browser QA covers a complete purchase.
- [ ] No order, payment, personal-data or fulfillment claim is enabled without the corresponding backend and owner-approved configuration.

Until backend activation is authorised and these tests pass, keep the existing guest-checkout form disabled. The cart is a browser convenience feature, not a reservation or purchase commitment.
