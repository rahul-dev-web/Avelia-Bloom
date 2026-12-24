# Phase 10 — Release readiness and Cloudflare transition

Date: 24 December 2026

## Verified repository and database state

- The latest reviewed source is on `main`; the Cloudflare vinext compatibility workflow and standard CI both passed on commit `71cc30e`.
- The Cloudflare compatibility workflow currently runs `npm ci` and `npx --yes vinext check`. This is a compatibility check, not a production Cloudflare deployment.
- The live Avelia Supabase project is `etbdmiauzlmxywfgfukd`, currently in the developer-owned `rahul-dev-builds` organization and in `eu-west-1`.
- Database read-back confirms all 18 repository migration files are applied, all 29 public application tables have RLS enabled, and all six application Storage buckets are present.
- The Supabase security/performance/health checks reported no warning-level or critical findings in the latest read-back. The public-function privilege audit found no `anon` EXECUTE grants; privileged checkout, payment, tracking and queue functions are restricted to `service_role`.
- There are no Supabase Edge Functions and no `pg_cron` jobs. The WhatsApp outbox therefore needs an external scheduler; this batch adds a Cloudflare Cron Worker rather than enabling another database scheduler.
- No owner account, live product, stock, shipping PIN/rate, UPI profile, customer order, or business secret has been fabricated.

## Cloudflare Workers added or hardened in this batch

### Support AI Worker

- The support Worker now requires `SUPPORT_SHARED_SECRET` for both `POST /v1/answer` and `GET /health`; the health endpoint no longer exposes model/service metadata to anonymous callers.
- The Workers configuration enables its `workers.dev` endpoint because the storefront proxy expects a Workers URL. This endpoint is not an anonymous API: every supported route checks the shared bearer secret.
- Before enabling `SUPPORT_AI_ENABLED`, set `SUPPORT_SHARED_SECRET` on the support Worker and the exact same value as `CLOUDFLARE_SUPPORT_AI_SECRET` on the storefront Worker. Set `CLOUDFLARE_SUPPORT_AI_URL` to the complete support Worker URL ending in `/v1/answer`.
- Keep `SUPPORT_AI_ENABLED=false` until authenticated success, unauthenticated rejection, rate limiting and timeout behavior have been verified.

### Notification dispatcher Worker

- Added `cloudflare/avelia-notification-dispatcher`.
- It runs every five minutes and sends an authenticated `POST /api/notifications/dispatch` request to the storefront.
- It validates the configured site URL against HTTPS Avelia domains or Cloudflare Workers preview hostnames before sending the secret, rejects redirects, and does not log provider/customer payloads.
- Configure `AVELIA_SITE_URL` as a plain Worker variable and `CRON_SECRET` as a Worker secret. The latter must exactly match the storefront's server-only `CRON_SECRET` and contain at least 32 characters.
- The dispatcher uses the existing bounded outbox batch/retry logic; it does not create a second queue or access Supabase directly.
- Added Node test-runner coverage for the support Worker auth gate and dispatcher URL/auth behavior. Standard GitHub CI now runs these tests before the Next.js lint/type-check/build.

## Main Next.js storefront migration — still a release gate

Cloudflare currently recommends vinext for Next.js on Workers. The compatibility check passed, but the actual `vinext init` step has not been run against this repository, and no Cloudflare storefront build, route smoke test or production deployment has been completed.

Do not add a guessed `wrangler.jsonc`, Vite configuration, or manually fabricated vinext dependency versions. Run the documented initializer from a clean checkout after the owner environment is ready:

1. `npx vinext init` — choose Cloudflare Workers when prompted. This generates the Vite/Workers configuration and installs the matching packages.
2. Review the generated changes, commit the resulting `package.json` and lockfile, then run `npm ci`, `npm run verify`, `npm run dev:vinext` and `npm run build:vinext`.
3. Deploy an isolated candidate with `npx @vinext/cloudflare deploy` in the client-owned Cloudflare account.
4. Smoke-test every storefront, admin, checkout, invoice, tracking, customisation, support and webhook route. Verify Supabase SSR cookies, Node crypto usage, private/public Storage paths and production environment binding behavior.
5. Only after acceptance should the client connect `aveliabloom.com` and DNS be switched. Keep Vercel available for rollback until Cloudflare is stable.

## Client-owned activation inputs still required

- Cloudflare account owner, account ID, GitHub connection, Workers AI availability and client-approved billing.
- Supabase target organization, plan and Developer invitation before transferring only the Avelia project.
- Domain registrar access and confirmation that `aveliabloom.com` is owned by the client.
- Client-controlled owner email to provision in Supabase Auth and the matching `store_admins` owner record.
- Server-only Supabase secret, verified UPI details/QR, approved products/variants/SKUs/prices/stock/photos, Delhivery credentials and pickup configuration, Meta credentials and approved templates.
- Owner-approved privacy notice, terms, cancellation, shipping, returns/refund policy, and receipt/legal seller details.

## Transfer and cutover safety

- Do not transfer the entire `rahul-dev-builds` organization. Transfer only project `etbdmiauzlmxywfgfukd` to the client's Supabase organization after the client invites the source owner account and confirms the target plan/billing.
- Supabase project transfer keeps the project ref, URL, keys, database, Auth and Storage, but project access and billing switch to the target organization. Re-authorize account-scoped integrations if prompted.
- Do not delete or pause Vercel before the Cloudflare candidate passes full acceptance and the domain cutover is confirmed.
- Do not enable checkout, customer customisation intake or AI support until the required owner secrets, privacy approvals and UAT gates are complete.

## Current release decision

The source-code/database implementation for Phases 4–9 is present and applied. This batch adds the missing scheduled notification runner and hardens support endpoint authentication. The remaining blockers are the actual vinext initialization/build, client-owned account setup and access transfer, owner/business credentials and approvals, Cloudflare deployment, DNS cutover, and human end-to-end acceptance. This project is not described as production-launch-ready.
