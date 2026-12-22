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
4. Start the development server:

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

Phase 1 standalone app foundation is complete. GitHub Actions CI run [#1](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51046424398) passed on 22 December 2026. The current homepage is a lightweight shell for validating the app structure and provisional design tokens; it is not the completed storefront. Product prices, stock, shipping offers, reviews, payment, shipping, and WhatsApp integrations must not be invented or activated without owner-approved inputs.
