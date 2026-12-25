# AVELIA BLOOM

Standalone ecommerce storefront for AVELIA BLOOM — “Carry love, Carry vibe”.

## Stack

- Next.js 16 App Router
- React 19
- TypeScript (strict mode)
- Tailwind CSS 4
- ESLint flat configuration

## Requirements

- Node.js 22.x (pinned in `.nvmrc` and `package.json`)
- npm

## Local development

1. Clone this repository.
2. Install dependencies:

   ```bash
   npm ci
   ```

3. Copy `.env.example` to `.env.local` when local environment variables are needed.
4. Start the development server.

   ```bash
   npm run dev
   ```

5. Open http://localhost:3000.

## Quality checks

Run all configured checks before committing:

```bash
npm run lint
npm run typecheck
npm run build
# or run all three in sequence
npm run verify
```

## Project boundaries

This repository is Avelia Bloom's independent codebase. It is linked to its own Vercel project and the dedicated Avelia Supabase project. The Local Business Demo Studio remains reference-only and is not a runtime dependency.

The Local Business Demo Studio repository is reference-only. Do not add Avelia routes, code dependencies, database objects, or deployment configuration there.

## Current status

- **Phase 1:** standalone app foundation and approved logo integration are committed. GitHub Actions run [#3](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51054538854) passed.
- **Phase 2:** responsive homepage and five informational page shells are committed. GitHub Actions run [#4](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51132439901) passed: ESLint, TypeScript type-check and Next.js production build.
- **Phase 2 follow-ups:** replace the clearly labelled CSS concept illustrations with approved lifestyle/product photography and perform mobile/desktop browser visual QA.
- **Phase 3 (batch 1):** added typed catalogue/variant contracts, the four data-driven collection definitions, Shop All and collection landing routes, reusable product cards, and desktop/mobile collection navigation.
- **Phase 3 (batch 2):** added a dynamic product detail route with variant selection, variant-aware gallery, thumbnail selection, quantity controls and inventory-state messaging. Add to bag remains disabled until the Phase 5 cart/checkout workflow exists. No saleable products are seeded until owner-approved product data is supplied.
- **Phase 3 (batch 3):** added shared client-side catalogue search and filters for product/variant text, collection, colour and availability. Options are derived from approved product data; colour and availability controls remain disabled until matching product variants/inventory data exist. Shop All and product collections share the same filter component. [Feature commit](https://github.com/rahul-dev-web/Avelia-Bloom/commit/6e8a81ec971d19858388a8eeb4ec6f8d95afe30a).
- **Phase 4–5 database:** the dedicated Supabase project `etbdmiauzlmxywfgfukd` is active in the owner's Auto-selected `eu-west-1` region. The eight Phase 4–5 migrations are applied and mirrored in `supabase/migrations/`; the original 19 public tables have RLS. Four base collection rows exist, but no product, variant, owner user or business configuration has been fabricated.
- **Phase 4 admin:** Supabase SSR magic-link sign-in and a database-backed `store_admins` role gate now protect the workspace. Product/variant/media CRUD, stock adjustments with audit, order review/state transitions, manual payment review, shipping PIN rules and UPI settings are wired to RLS-scoped database operations. The owner account still needs provisioning.
- **Engineering hardening:** generated and committed the genuine npm lockfile from GitHub Actions; standard CI now uses `npm ci`. The lockfile bootstrap run passed `npm ci` and `npm run verify`. Review the non-blocking ESLint support and GitHub Actions action-runtime deprecation warnings separately.
- **Phase 5:** server-side checkout, idempotency, stock reservation, authoritative paise pricing, PIN/shipping checks, pending manual-UPI payment, UTR submission, private proof upload and token-based tracking APIs are implemented. Checkout remains fail-closed until the server-only Supabase secret, approved products, active shipping PIN rules and verified UPI profile are configured.
- **Phase 5–10 frontend foundation (24 December 2026):** added customer order-status, tracking and invoice-access routes; a local-only customisation brief preview; support and policy status pages; privacy-safe robots/sitemap metadata; not-found UI; and linked admin screens for products, inventory, orders, invoices, shipping, notifications, customisations and store settings. Admin routes remain protected by the existing fail-closed gate. Invoice, Delhivery shipping and WhatsApp screens are now connected to Phase 6–8 backends; AI support and policy approval remain later work.
- **Phase 6 invoice automation:** five additional migrations create receipt settings/documents, sequence-backed unique numbering, a verified-payment trigger, immutable order snapshots, private PDF storage, admin register/manual issue/automatic issue/retry, and secure customer-token downloads. The implemented document is explicitly a **non-GST payment receipt**, not a GST tax invoice. Owner/accountant document-type approval, seller legal details and receipt prefix are still pending; automatic issuance defaults off. No invoice data is seeded.
- **Phase 7 Delhivery shipping:** protected pickup/package settings, staging/production server tokens, paid-and-verified order manifestation, AWB, tracking refresh/Scan Push ingestion, private labels, cancellation and customer token tracking are implemented. Owner Delhivery credentials, registered pickup details, provider webhook activation and staging UAT remain required.
- **Phase 8 WhatsApp notifications:** checkout opt-in and per-order consent, opt-out handling, Meta utility template submission/status sync, event-driven deduplicated outbox, approved-template-only sending, bounded retry, delivery webhooks and admin queue controls are implemented. Real WABA credentials, sender/webhook configuration and approved templates remain required.
- **Remaining later-phase integrations:** verified AI support, approved legal/policy content, full browser/device QA and owner acceptance. GST tax-invoice support is not part of the receipt-only Phase 6 implementation.

Product prices, stock, shipping offers, reviews, delivery promises, and policies must not be invented or activated without owner-approved inputs.


### Phase 5 — original checkout design record (24 December 2026; superseded by the implementation close-out below)

- Added supabase/drafts/phase5_checkout_schema_additions.sql as a separate, unexecuted draft after review of the Phase 4 model. It covers checkout idempotency, inventory reservations/expiry metadata, owner-managed PIN serviceability and charges, owner-verified UPI profile state, payment-reference deduplication scope, and tracking-token expiry/revocation metadata.
- Added docs/phase5-verification-plan.md with transaction, idempotency, concurrency, inventory, shipping, payment, tracking, privacy and RLS acceptance cases.
- Updated the checkout/payment contract to point to the schema amendment and to distinguish schema design from operational implementation.
- This is the complete repository-side design/preparation work possible under the current decision to defer Supabase. It is **not production checkout completion**: no order endpoint, database transaction, payment capture/verification or real tracking flow is active.
- GitHub Actions validates the Next.js lint/type-check/build only. It does not parse or execute these SQL drafts.


### Phase 1–3 implementation review — 24 December 2026

- Phase 1 standalone app, logo, base routes, design tokens, generated `package-lock.json`, and CI using `npm ci` are present. GitHub Actions verified a clean install and `npm run verify`; real-browser desktop/mobile QA remains open.
- Phase 2 homepage, collection highlights, content pages, accessible navigation and responsive CSS are present. Approved lifestyle/product photography is still not supplied; browser visual QA remains open.
- Phase 3 typed catalogue contracts, four collection records, Shop All/collection/product routes, variant/gallery/quantity behaviour and data-driven search/filter are present. The catalogue intentionally has no active products because approved names, designs, SKUs, photos, prices, stock and off-white/beige classification are not all supplied.
- The roadmap places the shared production database, Supabase Auth, RLS, admin CRUD and live catalogue data in Phase 4. There is no Phase 1–3 application database migration; the hosted `public` schema intentionally remains empty. The existing Phase 4 schema remains a draft until its default-privilege hardening, migration testing and activation gates are completed.


### Phase 1–3 setup close-out — 24 December 2026

- Generated and committed `package-lock.json` using npm on a GitHub-hosted Node 22 runner (lockfileVersion 3; not hand-written).
- Verified `npm ci --no-audit --no-fund` and `npm run verify` (ESLint, TypeScript type-check and Next.js production build) successfully.
- Updated `.github/workflows/ci.yml` to use `npm ci`; removed the temporary one-time lockfile bootstrap workflow after the lockfile was committed.
- Supabase project `etbdmiauzlmxywfgfukd` remains `ACTIVE_HEALTHY` in the owner-selected Auto region `eu-west-1`. No Phase 1–3 database migration is required; `public` has no application tables and migration history is empty.
- Phase 4 preflight: future-object default privileges in `public` grant broad access to `anon`, `authenticated` and `service_role` for objects created by `postgres` and `supabase_admin`. Harden defaults and apply explicit grants before the first Phase 4 application migration.
- Phase 2 remains open for owner-approved lifestyle/product photography and real browser QA. Phase 3 remains open for owner-approved product/variant/SKU/price/stock/media records and browser/keyboard QA. No product data or saleable catalogue items have been fabricated.
- Created the dedicated Vercel project `avelia-bloom` linked to this repository's `main` branch. The initial deployment is `READY` at `https://avelia-bloom.vercel.app` (Vercel reports its target as `production`; generated Vercel domains require team SSO). The custom `aveliabloom.com` domain is not connected and this is not a production-store launch.
- Vercel project configuration is aligned to Node `22.x` and `npm ci`; `NEXT_PUBLIC_SITE_URL` is configured to the current Vercel hostname for metadata/sitemap generation. Change it when the owner connects the final domain.


### Phase 4–5 implementation close-out — 24 December 2026

- Eight migrations are applied to Supabase and checked against the live migration history. All 19 public application tables have RLS; storage buckets and scoped policies exist for public product media, private payment proofs and private store assets.
- The public storefront now reads only active catalogue data from Supabase. Admin operations are cookie-session authenticated and require a matching owner/admin row in public.store_admins.
- Anonymous RLS smoke test: 4 collection rows visible; orders/payments have no anonymous SELECT grant; no anonymous order INSERT or admin RPC execution.
- Authenticated non-admin smoke test: role predicate false, zero visible orders/products in the empty database, admin inventory RPC denied, draft product INSERT denied. A real owner/admin session remains untested because no Auth user exists yet.
- Phase 5 implements transactional guest checkout with idempotency, payload fingerprint, server-calculated pricing and shipping, stock reservations, pending UPI payment, secure hashed tracking token, UTR submission, optional private proof upload, admin verification/rejection and limited public status.
- Rejected payments release stock reservations and cannot resubmit a UTR against the same order; a new order is required.
- Generated Supabase database types are committed at lib/supabase/database.types.ts. The genuine package-lock.json now includes @supabase/ssr 0.12.7 and @supabase/supabase-js 2.121.0. GitHub Actions clean install + lint + typecheck + production build pass on Node 22.
- Owner-controlled activation remains: add the owner's Supabase Auth user and store_admins row, set encrypted SUPABASE_SECRET_KEY in Vercel, enter approved products/SKUs/prices/stock/media, configure verified PIN/shipping rules and UPI profile. See docs/phase4-5-owner-activation.md.
- QA and manual owner acceptance remain outstanding. The backend does not create real orders until its required secrets and owner-approved data are present.


## Phase 9–10 implementation update — 24 December 2026

- Phase 9 adds persistent customisation enquiry intake, private Supabase storage, admin-only RLS, a service-role submission RPC, rate limiting, and an auditable admin quote/status workflow.
- Customer intake is deliberately disabled by default until the owner approves the privacy notice and supplies the required server-only secrets.
- General support chat is a non-persistent, limited-knowledge assistant. It cannot access customer accounts, orders, payment, shipment, stock or refund data.
- The separate Cloudflare Workers AI script is deployed with an AI binding and rate-limit binding. Its workers.dev endpoint remains disabled until its shared secret is provisioned and verified.
- Phase 10 adds a GitHub Actions vinext compatibility workflow and records the Cloudflare transition gates.
- Vercel remains the live storefront origin. No DNS or custom-domain switch was made. The Next.js storefront will move only after an isolated Cloudflare deployment and full regression checks pass.
- Remaining launch blockers: real owner Auth/admin provisioning, SUPABASE_SECRET_KEY, owner-approved catalogue and photos, UPI/PIN configuration, Delhivery credentials/UAT, WhatsApp credentials/templates, approved legal content, and manual browser/accessibility/transactional QA.


## Latest Cloudflare handoff engineering update — 24 December 2026

- Latest handoff commit: [`61a8c3f`](https://github.com/rahul-dev-web/Avelia-Bloom/commit/61a8c3f208532bb729fd494c1f795e4810bed1f5).
- Standard CI passed on this commit: Cloudflare Worker unit tests, ESLint, TypeScript type-check and the Next.js production build. [CI run](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51603561171).
- Cloudflare vinext compatibility check passed on this commit. [Compatibility run](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51603561151). This does **not** mean the Next.js storefront has been deployed or accepted on Cloudflare.
- Hardened the AI support Worker so both `/health` and `/v1/answer` require the shared bearer secret. Added unit coverage. The workers.dev endpoint is enabled for authenticated upstream use only; keep AI disabled until the client sets matching secrets and completes verification.
- Added `cloudflare/avelia-notification-dispatcher/`: a five-minute Cron Worker that calls the existing bounded WhatsApp outbox dispatcher with the server-only `CRON_SECRET`. Added tests for URL validation, authentication and secret strength.
- Live Supabase audit is documented in [`supabase/README.md`](supabase/README.md): 18 migrations applied, 29/29 public tables with RLS, six Storage buckets, no Edge Functions or pg_cron jobs, and no warning/critical findings in the latest platform checks.
- The Cloudflare storefront still requires the documented `npx vinext init` step, a generated-config review, a real vinext build and isolated route/runtime regression tests. Do not fabricate a Wrangler/Vite setup or perform DNS cutover before this passes.
- Vercel remains untouched as the current origin and rollback target. No client-owned deployment, domain cutover, live payment or production-store launch is claimed.


## Current release snapshot — 25 December 2026

The earlier phase notes above are historical implementation records. For the current Cloudflare and owner-activation state, see [Phase 11 — Cloudflare live deployment and supplied brand assets](docs/phase11-cloudflare-live-and-brand-assets.md).

- **Cloudflare storefront:** deployed and opened by the owner at https://avelia-bloom.aveliabloom-official.workers.dev/. Custom domain/DNS cutover is still pending; retain Vercel as rollback.
- **Supabase:** project transfer to the client's account is confirmed by the owner. The owner Auth UUID and `store_admins` owner role row were provisioned by the owner. Actual magic-link sign-in/admin access remains unverified due to invalid/expired links and Supabase email rate limiting.
- **Brand assets:** supplied original wordmark is wired into header and footer; concept screenshots are retained under `docs/design-references/` only. CI and Cloudflare compatibility workflows passed on commit `1639556`.
- **Still required before launch:** resolve owner login, verify Cloudflare environment bindings/secrets, enter approved products/variants/SKUs/prices/stock/photos, configure UPI and shipping, complete Delhivery and WhatsApp provider setup, approve legal/policy content, complete end-to-end and device QA, then connect the custom domain.
- **Deferred by decision:** custom SMTP and email template changes until the business has a domain and mail provider. AI support and customisation intake remain disabled until their secrets and policy/UAT gates are met.

Do not treat a successful workers.dev deployment or passing CI as proof that payments, shipping, notifications, admin login or the full ecommerce journey are production-ready.


## Phase 12 — Admin usability and product media (25 December 2026)

- Removed the misleading hard-coded `Backend not connected` label. Protected Admin pages now show `Database connected` only after the route is admitted through the Supabase Auth + `store_admins` owner/admin gate.
- Hardened the PKCE callback response so session cookies are written to the exact redirect response returned to the browser. A missing PKCE verifier gets a dedicated same-browser explanation. The owner must complete the email link in the same browser/device/profile where sign-in began; on Android Gmail use Open in Chrome before completing the link.
- Product draft creation now accepts an optional primary product photo and alt text. The product gallery shows stored image previews and supports additional front/back/detail/lifestyle/other images attached either to the whole product or a specific variant.
- Image upload accepts JPEG/PNG/WebP up to 10 MB and stores media in the existing product-media bucket. Drafts remain unpublished until explicitly activated.
- CI and Cloudflare compatibility passed on source commit [0175457](https://github.com/rahul-dev-web/Avelia-Bloom/commit/01754578d0e0b8e99251bd5d9a8d23b490cc32e0): [CI](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51737996564) · [Cloudflare compatibility](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51737996607).
- Full notes: [Phase 12 — Admin usability, session persistence and product media](docs/phase12-admin-usability-session-and-product-media.md).
- The new code is committed to main; confirm that the client-owned Cloudflare Worker has deployed commit `0175457` or later before testing. The connected developer Cloudflare account is not the client's deployment account.

- Variant prices in Owner Products are entered as INR rupees (e.g. `499.00`); server actions convert to integer paise for database storage. The primary product photo can be uploaded during draft creation; additional gallery images and variant-specific associations are available on each product record.
- Admin callback now persists Supabase SSR session cookies on its redirect and explains the PKCE same-browser requirement. Confirm client Cloudflare deployment includes commit `914771d` or later before testing the changes.


## Phase 13 — GST Tax Invoice foundation (25 December 2026)

The project now contains a configurable GST Tax Invoice / Bill of Supply foundation, including seller registration settings, product HSN/GST classification, separate billing and delivery addresses, server-side tax calculation, order tax snapshots, FY-wise document numbering and GST-aware PDF rendering.

**Safe default:** no `invoice_settings` row or GST seller profile has been configured yet. Checkout remains in `payment_receipt` mode unless the owner explicitly configures a verified tax document mode. No GSTIN, HSN or rates have been invented or seeded.

**Activation gates:** client/CA must confirm Regular vs Composition scheme, GSTIN/state, product HSN/rates/cess, shipping tax treatment, reverse-charge and e-invoice/IRN status, authorised signature method, and invoice timing. RCM and IRN-required checkout are blocked until their workflows are implemented. Credit/debit notes, GST returns and special bill-to/ship-to place-of-supply cases are not implemented.

Implementation notes: [Phase 13 — GST Tax Invoicing](docs/phase13-gst-tax-invoicing.md). This is a technical foundation, not a CA-approved production tax-invoice release.


### GST seller certificate profile prefilled (25 December 2026)

The supplied GST REG-06 certificate details have been added to the live seller invoice settings: legal name **ALIYA BISHT**, trade name **AVELIA BLOOM**, Regular registration, Uttarakhand State Code `05`, and the Rishikesh principal place of business.

**GSTIN is not yet saved or verified.** The photo's visually read GSTIN fails the Mod-36 checksum, the QR could not be decoded from the compressed photo, and the signature panel shows "Signature Not Verified". Obtain the exact GSTIN from the original certificate PDF or the official [GST Portal Search Taxpayer](https://services.gst.gov.in/services/quicklinks/searchtxp) and check Active status before marking it verified.

Live `invoice_settings` remains `payment_receipt`; seller GSTIN is NULL, portal verification false, shipping tax pending, reverse charge and e-invoice status unconfirmed, and automatic issue is off. Do not enable GST Tax Invoice until the exact GSTIN and CA classifications/compliance inputs are confirmed.

Further detail: [Phase 13 GST Tax Invoicing](docs/phase13-gst-tax-invoicing.md).


GSTIN subsequently clarified by the owner as `05IJPPB0312C1ZV`; the value passes the database checksum and is saved. **GST Portal verification remains pending** (`seller_gstin_portal_verified=false`), so Payment Receipt remains the active document mode.


GST Portal Search Taxpayer screenshot has now confirmed GSTIN `05IJPPB0312C1ZV` as **Active**, with legal name ALIYA BISHT, trade name AVELIA BLOOM, Proprietorship and Regular taxpayer type. The live Supabase seller profile is marked portal-verified. This does **not** activate GST invoicing: Payment Receipt remains selected until CA confirms product HSN/rates, shipping tax, reverse-charge and e-invoice applicability.


## Razorpay payment gateway

- Checkout uses Razorpay Standard Checkout. The server creates a Razorpay Order from the authoritative Supabase order total in paise.
- The browser callback is verified server-side using the stored Razorpay Order ID and the Key Secret; the server then fetches the payment from Razorpay and only settles a payment whose provider status is `captured`.
- The webhook endpoint is `/api/webhooks/razorpay`. Configure `payment.captured` and `payment.failed` events in Razorpay Dashboard. Webhook signatures are checked against the raw request body and duplicate deliveries are idempotent.
- Configure `SUPABASE_SECRET_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, and `RAZORPAY_WEBHOOK_SECRET` as runtime Secrets on Cloudflare Worker `avelia-bloom`. The APIs remain fail-closed until they are present; use Test Mode credentials before live.
- Do not put Razorpay credentials in `NEXT_PUBLIC_*` variables or commit their values to Git.
- Legacy Cashfree database columns, migration history and event table are retained for audit compatibility; the active application checkout routes and UI use Razorpay.
