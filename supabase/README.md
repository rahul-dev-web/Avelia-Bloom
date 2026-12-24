# Avelia Bloom — Supabase backend

## Live project

- Project: Avelia-Bloom
- Project ref: etbdmiauzlmxywfgfukd
- Organization: rahul-dev-builds
- Region: eu-west-1 — owner-selected through Supabase Auto region scan. Retain this project; no Mumbai replacement is planned.
- Database: PostgreSQL 17.12
- State: ACTIVE_HEALTHY

## Applied migrations

All eight migrations are applied to the live project and mirrored in supabase/migrations:

1. 20261224050020_phase4_store_core.sql
2. 20261224050152_phase5_checkout_core.sql
3. 20261224050301_phase4_admin_workflows.sql
4. 20261224050359_phase5_checkout_transactions.sql
5. 20261224050928_phase4_phase5_rls_rpc_hardening.sql
6. 20261224051648_phase4_phase5_policy_performance.sql
7. 20261224052016_phase5_payment_submission_guard.sql
8. 20261224052149_phase4_public_admin_policy_split.sql

lib/supabase/database.types.ts is generated from the live public schema. The app uses @supabase/ssr and @supabase/supabase-js pinned in package.json and the committed lockfile.

## Schema and storage state

There are 19 public application tables. RLS is enabled on every table. Current records:

- Categories: 4 approved base collection rows.
- Products and variants: 0.
- Auth users and store_admins: 0.
- Shipping PIN rules and UPI payment profiles: 0.
- Orders, payments and reservations: 0.

Storage buckets:

- product-media: public product photographs, JPEG/PNG/WebP, max 10 MB.
- payment-proofs: private customer payment proof files, JPEG/PNG/WebP/PDF, max 5 MB.
- store-private: private UPI QR and store documents, JPEG/PNG/WebP/PDF, max 10 MB.

No sample products, fake SKUs, prices, stock counts, shipping rates, UPI details, users or customer records were seeded.

## Security model

- Every public table has RLS enabled.
- Anonymous users can read active catalogue categories/products/variants/media/collection relationships and public store settings only.
- Anonymous users have no table-level SELECT or INSERT grant on orders/payments and cannot execute admin RPCs.
- Authenticated non-admin users are filtered to public catalogue rows; admin-only RPCs reject them. Database-backed store_admins role checks are used, never editable user_metadata.
- Admin RPCs for inventory, order transition and payment review use SECURITY INVOKER, explicit authenticated grants and RLS checks.
- The checkout creation, payment-reference, tracking and proof-upload service path requires the server-only SUPABASE_SECRET_KEY; those privileged functions are not executable by anon/authenticated.
- Public tracking tokens are random bearer tokens; only their SHA-256 hashes are stored. Public status exposes order/payment/shipment status only.
- Payment proofs and UPI QR assets are private. Admin proof links are signed for 90 seconds.
- postgres future-object defaults were hardened to revoke anon/authenticated access and function execution. The connected SQL role cannot alter Supabase platform-owned supabase_admin default privileges; this limitation is documented and the application migrations are executed as postgres.
- Supabase advisors currently report only unused-index informational notices. No security warning, duplicate permissive policy or auth-init-plan warning remained after the hardening migrations.

## Application wiring

- Public storefront reads active products, variants, media and collection assignments from Supabase using the SSR publishable-key client.
- Admin pages use the signed-in user's SSR client and RLS, not a server-role key for normal CRUD.
- Product CRUD, variant CRUD, product media upload, collection placement, inventory adjustment, order list/state transition, payment approval/rejection, PIN rules and UPI setup are wired under protected admin routes.
- Guest checkout recalculates active product/variant price, stock, shipping and total in one database transaction. Idempotency is enforced by a unique key and payload fingerprint; inventory is reserved with an expiry.
- Manual payment remains pending until an admin verifies the bank transaction. UTR or proof submission does not verify a payment.
- Payment rejection releases inventory reservations and does not allow a second UTR against the same order; a new checkout/order is required.
- Checkout, status tracking and proof upload fail closed while SUPABASE_SECRET_KEY is missing.

## Remaining owner-controlled activation

See docs/phase4-5-owner-activation.md.

The current blocker is not a schema or implementation gap: the project has no Auth users/admin row, no server-only Supabase secret configured in Vercel, no approved saleable product data, no shipping PIN/rate rules and no verified UPI profile. Checkout must not accept orders until those values are supplied. Real admin-session, owner account and end-to-end transaction testing remain manual verification gates.


## Phase 6 — Invoice automation

Migration set: `20261224055753_phase6_invoice_automation`, `20261224055932_phase6_invoice_settings_fk_index`, and `20261224060046_phase6_admin_invoice_rpc_security`.

The current implemented document type is a non-GST payment receipt. The owner must confirm the seller legal identity and whether a receipt-only workflow is appropriate before enabling issuance. GSTIN, tax rates and tax invoice wording are intentionally not fabricated.

- `invoice_settings` stores seller identity, receipt prefix and automatic-issue toggle.
- `invoice_documents` stores immutable order snapshots, unique number, generation state, PDF path and SHA-256 digest.
- The payment-verification transaction queues a receipt only when the order becomes paid and payment verified; sequence + unique `order_id` prevent duplicates.
- PDF files use the private `invoice-documents` Storage bucket (PDF only, 5 MB).
- Admins use a 90-second signed link. Customer downloads validate the original secure order token against expiry/revocation and receive a 120-second signed URL.
- Service-side PDF generation requires `SUPABASE_SECRET_KEY` in Vercel. Missing configuration fails closed and leaves a retryable record; it does not change a verified payment.
- The PDF template currently supports WinAnsi characters and rejects unsupported Unicode instead of writing corrupted text.
