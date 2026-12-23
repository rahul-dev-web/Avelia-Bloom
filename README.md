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
- **Phase 4 (batch 1):** added the initial Supabase relational model and RLS design draft under `supabase/`. Per the owner's instruction, no hosted project is being created or linked yet; no Supabase credentials, packages, migrations or live database changes have been applied. The draft must be converted into a CLI-generated migration and tested locally when backend activation is authorised near Phase 10.
- **Phase 4 (batch 2):** added a branded owner-access status page and the initial responsive admin workspace shell. All `/admin/*` workspace routes remain fail-closed and redirect to the status page until Supabase SSR authentication and a database-backed owner-role check are implemented. No fake login, sample metrics or real customer data were added.
- **Engineering hardening:** add a committed lockfile and switch CI to `npm ci`; review the non-blocking ESLint support and GitHub Actions Node runtime warnings in run #4.
- **Phase 5 (batch 2):** documented the checkout/payment backend contract, transaction and idempotency requirements, manual-UPI lifecycle, security boundaries, failure responses, and schema gaps. This is a design spec only; no order API, migration, payment handling or Supabase project was activated.
- **Still pending:** approved catalogue product records and photography, browser-based interaction QA against real product records, lockfile/CI hardening, live inventory, server-backed order creation, payment/UPI verification, admin order/payment handling, invoice, shipping, order tracking, and WhatsApp integrations. The cart UI is implemented, but no order can be placed until the secure backend and owner-approved business data are connected. The product list remains empty until owner-approved data is supplied.

Product prices, stock, shipping offers, reviews, delivery promises, and policies must not be invented or activated without owner-approved inputs.
