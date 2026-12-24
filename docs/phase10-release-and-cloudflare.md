# Phase 10 — Release readiness and Cloudflare transition

Date: 24 December 2026

## Delivered
- Documented the final release gates and separated the Cloudflare AI service from the Next.js storefront.
- Added a GitHub Actions compatibility workflow running npm ci and npx vinext check on main pushes and pull requests.
- Deployed the Avelia Support AI Worker script to Cloudflare Account; AI and rate-limit bindings are present.
- Kept the Worker workers.dev subdomain disabled until the shared secret is provisioned and tested.
- Kept Vercel as the live storefront host. No DNS, custom-domain or production traffic switch was made.

## Release gates
- Provision the real owner Supabase Auth user and store_admins record.
- Configure SUPABASE_SECRET_KEY in Vercel Production.
- Add owner-approved products, variants, SKUs, prices, stock and images.
- Configure verified UPI and PIN serviceability.
- Configure Delhivery credentials, pickup details and staging UAT.
- Configure Meta WhatsApp credentials and approved Utility templates.
- Approve privacy, terms, cancellation, shipping, returns and refund language.
- Complete real desktop/mobile, keyboard/accessibility, security and end-to-end purchase QA.
- Pass vinext compatibility, deploy a non-production Next.js candidate on Cloudflare, and compare it against the current Vercel deployment before a DNS switch.

## Hosting decision
Cloudflare Workers hosts the separate AI support script; Vercel continues to host the storefront. The AI Worker is not publicly enabled until secret binding and end-to-end verification are complete. The Next.js 16 storefront is not migrated because the Cloudflare vinext adapter/compatibility check and isolated deployment have not yet passed.
