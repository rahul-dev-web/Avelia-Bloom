# Phase 10 — Release readiness and Cloudflare transition

Date: 24 December 2026

## Latest handoff engineering commit

- Current `main` handoff commit: [`61a8c3f`](https://github.com/rahul-dev-web/Avelia-Bloom/commit/61a8c3f208532bb729fd494c1f795e4810bed1f5).
- Standard CI passed: Cloudflare Worker unit tests, ESLint, TypeScript type-check and Next.js production build. [CI run](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51603561171).
- Cloudflare vinext compatibility check passed. [Compatibility run](https://github.com/rahul-dev-web/Avelia-Bloom/actions/runs/51603561151).
- The compatibility command is not a Cloudflare deployment, route acceptance test or production DNS cutover.

## Delivered in the handoff batch

### Support AI Worker
- Both `GET /health` and `POST /v1/answer` require `SUPPORT_SHARED_SECRET`.
- The Worker has a workers.dev route so the server-side storefront proxy can call it. The route is not an anonymous endpoint: all supported paths require the bearer secret.
- Added tests for anonymous rejection, authenticated health, answer-path authentication and unknown routes.
- Keep `SUPPORT_AI_ENABLED=false` until the client provisions a strong secret on the Worker, the identical value as `CLOUDFLARE_SUPPORT_AI_SECRET` on the storefront, and the full Worker URL in `CLOUDFLARE_SUPPORT_AI_URL`; then verify success, rejection and rate-limiting.

### WhatsApp outbox scheduler
- Added `cloudflare/avelia-notification-dispatcher/` with a five-minute Cron Trigger.
- It calls the existing `POST /api/notifications/dispatch` endpoint with a server-only bearer `CRON_SECRET`.
- It validates the site host and HTTPS URL before sending the credential, rejects redirects and does not log customer/provider payloads.
- Configure `AVELIA_SITE_URL` as a plain Worker variable and `CRON_SECRET` as a Worker secret. The value must match the storefront's `CRON_SECRET` and be at least 32 characters.
- Tests cover scheduled invocation, bearer authorization, host validation and secret strength.

## Supabase live read-back

- Project `etbdmiauzlmxywfgfukd` is `ACTIVE_HEALTHY`, PostgreSQL 17.12, region `eu-west-1`, currently under `rahul-dev-builds`.
- Exactly 18 repository migrations are applied to the live project.
- 29 public tables; RLS enabled on all 29.
- Six Storage buckets with private/public scope as documented in `supabase/README.md`.
- No Supabase Edge Functions and no `pg_cron` jobs.
- The security/performance/health checks completed without warning-level or critical findings in the latest read-back. The public-function privilege audit found no `anon` EXECUTE grants.
- There are four base collection rows but no Auth user/admin row, saleable products/variants, shipping rules, UPI profile or orders. This is intentional; no customer/business data is fabricated.
- Transfer only this Avelia project to the client's new organization; do not transfer the full developer organization. See `supabase/README.md`.

## Main Next.js storefront migration — still a release gate

Cloudflare recommends vinext for Next.js on Workers. The compatibility workflow passed, but `npx vinext init` has not been run against this repository, and no Cloudflare storefront build, route smoke test or production deployment has been completed.

After the client-owned Cloudflare account is created and connected:

1. Run `npx vinext init` from a clean checkout and choose Cloudflare Workers. Review the generated Vite/Workers configuration and matching package changes; keep the existing Next.js toolchain available during the migration.
2. Commit the generated dependency/lockfile changes and verify `npm ci`, `npm run verify`, `npm run dev:vinext` and `npm run build:vinext`.
3. Deploy an isolated candidate in the **client's** Cloudflare account.
4. Test storefront, admin, Supabase SSR cookies, checkout, invoice, tracking, uploads, customisation, support, Delhivery/WhatsApp webhook and scheduled dispatcher behavior in that candidate.
5. Only after acceptance connect `aveliabloom.com` and switch DNS. Keep Vercel available for rollback until the Cloudflare candidate is stable.

Do not handwrite a guessed `wrangler.jsonc`, Vite config or vinext package version in place of the supported initializer. vinext remains beta; a passing compatibility check alone is insufficient for production acceptance.

## Client-owned activation inputs still required

- Cloudflare account owner, account ID, Workers AI availability, GitHub app authorization and client-approved billing.
- Supabase target organization, plan/billing confirmation and Developer invitation before transferring only the Avelia project.
- Domain registrar access and confirmation the client owns `aveliabloom.com`; preserve and verify email MX/SPF/DKIM/DMARC records before nameserver changes.
- Client owner email: create the real Supabase Auth account and matching `store_admins` owner row only after the client confirms the address.
- Set `SUPABASE_SECRET_KEY` server-side in the Cloudflare storefront Worker.
- Approved product names/photos/variants/SKUs/prices/stock, UPI payee/ID/QR, serviceable PIN/rates and package/pickup settings.
- Delhivery staging/production token, pickup setup, webhook secret and provider UAT.
- Meta WABA, phone number, access token, app secret, verify token, approved Utility templates and webhook UAT.
- Legal business name, GST/receipt decision, privacy notice, terms, cancellation, shipping, returns/refund policies and customisation consent/retention approval.
- Shared Worker secret, worker URL, support toggle and cron secret configuration described above.
- Human desktop/mobile/accessibility, real-owner login, transaction/concurrency, payment and complete end-to-end acceptance tests.

## Transfer and cutover safety

- Do not transfer the entire `rahul-dev-builds` organization. Transfer only project `etbdmiauzlmxywfgfukd` after the target-org invitation and plan checks.
- Supabase project transfer preserves DB/Auth/Storage, project ref, API URL and keys; target-org member roles and billing apply. Re-authorize source-organization-scoped tokens/integrations as needed. Region remains `eu-west-1`.
- Do not delete, pause or disconnect Vercel before the client-owned Cloudflare candidate passes acceptance and DNS cutover is confirmed.
- Keep checkout, customisation intake, WhatsApp sending and AI support gated until the owner secrets, approvals and UAT gates are complete.

## Release decision

Phases 4–9 code and database migrations are present and applied to the existing Supabase project. The handoff batch adds the missing scheduled notification runner and secures the support Worker. The Phase 10 compatibility and CI checks passed. The Next.js vinext initialization/build, client-owned Cloudflare deployment, account transfer, client-provided integrations, DNS cutover and human acceptance tests remain outstanding. Avelia Bloom is **not yet production-launch-ready**.
