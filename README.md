# AVELIA BLOOM

Standalone ecommerce storefront for AVELIA BLOOM — “Carry love, Carry vibe”.

## Stack

- Next.js 16 App Router
- React 19
- TypeScript (strict mode)
- Tailwind CSS 4
- ESLint flat configuration

## Requirements

- Node.js 20.9 or newer (Node 22 is selected in `.nvmrc`)
- npm

## Local development

1. Clone this repository.
2. Install dependencies:

   ```bash
   npm install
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

This repository is Avelia Bloom's independent codebase. It has its own hosting project, environment variables, Supabase project/database, and deployment pipeline when those phases begin.

The Local Business Demo Studio repository is reference-only. Do not add Avelia routes, code dependencies, database objects, or deployment configuration there.

## Current status

- **Phase 1:** standalone app foundation and approved logo integration are committed. GitHub Actions run [#3](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51054538854) passed.
- **Phase 2:** responsive homepage and five informational page shells are committed. GitHub Actions run [#4](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51132439901) passed: ESLint, TypeScript type-check and Next.js production build.
- **Phase 2 follow-ups:** replace the clearly labelled CSS concept illustrations with approved lifestyle/product photography and perform mobile/desktop browser visual QA.
- **Phase 3 (batch 1):** added typed catalogue/variant contracts, the four data-driven collection definitions, Shop All and collection landing routes, reusable product cards, and desktop/mobile collection navigation.
- **Phase 3 (batch 2):** added a dynamic product detail route with variant selection, variant-aware gallery, thumbnail selection, quantity controls and inventory-state messaging. Add to bag remains disabled until the Phase 5 cart/checkout workflow exists. No saleable products are seeded until owner-approved product data is supplied.
- **Phase 3 (batch 3):** added shared client-side catalogue search and filters for product/variant text, collection, colour and availability. Options are derived from approved product data; colour and availability controls remain disabled until matching product variants/inventory data exist. Shop All and product collections share the same filter component. [Feature commit](https://github.com/rahul-dev-web/Avelia-Bloom/commit/6e8a81ec971d19858388a8eeb4ec6f8d95afe30a).
- **Phase 4 (batch 1):** added the initial Supabase relational model and RLS design draft under `supabase/`. The owner selected the existing `Avelia-Bloom` project through Supabase Auto region scan; retain its resolved region `eu-west-1` and do not create a Mumbai replacement as part of Phases 1–3. No schema migrations, Avelia tables, Storage buckets, Auth users or Edge Functions have been added. The project has not been connected to the Next.js runtime.
- **Phase 4 (batch 2):** added a branded owner-access status page and the initial responsive admin workspace shell. All `/admin/*` workspace routes remain fail-closed and redirect to the status page until Supabase SSR authentication and a database-backed owner-role check are implemented. No fake login, sample metrics or real customer data were added.
- **Engineering hardening:** generated and committed the genuine npm lockfile from GitHub Actions; standard CI now uses `npm ci`. The lockfile bootstrap run passed `npm ci` and `npm run verify`. Review the non-blocking ESLint support and GitHub Actions action-runtime deprecation warnings separately.
- **Phase 5 (checkout foundation):** cart and disabled guest-checkout UI are implemented. The backend contract, separate Phase 5 schema-additions draft, and checkout/payment verification matrix are documented. No order API, real payment handling or live Supabase project is active; checkout remains fail-closed until backend activation and owner-approved inputs.
- **Phase 5–10 frontend foundation (24 December 2026):** added customer order-status, tracking and invoice-access routes; a local-only customisation brief preview; support and policy status pages; privacy-safe robots/sitemap metadata; not-found UI; and linked admin screens for products, inventory, orders, invoices, shipping, notifications, customisations and store settings. Admin routes remain protected by the existing fail-closed gate. No backend operations, submissions, invoices, AWBs, messages or AI answers are simulated.
- **Phase 5–10 backend/integration gates remain open:** Supabase migrations and live server-side transactions, owner-approved product/shipping/payment/legal data, invoice generation, Delhivery, WhatsApp, verified AI support, full security tests and browser QA. The new UI is a frontend foundation, not completion of the operational phases.

Product prices, stock, shipping offers, reviews, delivery promises, and policies must not be invented or activated without owner-approved inputs.


### Phase 5 — checkout design close-out (24 December 2026)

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
