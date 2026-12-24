# Avelia Bloom — Supabase production project

Last live read-back: 24 December 2026.

## Project identity and ownership

- Project: `Avelia-Bloom`
- Project ref: `etbdmiauzlmxywfgfukd`
- Current organization: `rahul-dev-builds` (developer-owned source organization)
- Region: `eu-west-1` (owner-selected Supabase Auto region; project transfer does not change region)
- Database: PostgreSQL 17.12
- Current project status: `ACTIVE_HEALTHY`
- Target: transfer **this project only** into the client's new Supabase organization after the client invites the source Owner account into that target organization. Do not transfer the entire `rahul-dev-builds` organization.

## Applied migration history

A live migration read-back returned exactly 18 applied migrations. Each matching SQL file is present in `supabase/migrations/` on GitHub `main`.

1. `20261224050020_phase4_store_core.sql`
2. `20261224050152_phase5_checkout_core.sql`
3. `20261224050301_phase4_admin_workflows.sql`
4. `20261224050359_phase5_checkout_transactions.sql`
5. `20261224050928_phase4_phase5_rls_rpc_hardening.sql`
6. `20261224051648_phase4_phase5_policy_performance.sql`
7. `20261224052016_phase5_payment_submission_guard.sql`
8. `20261224052149_phase4_public_admin_policy_split.sql`
9. `20261224055753_phase6_invoice_automation.sql`
10. `20261224055932_phase6_invoice_settings_fk_index.sql`
11. `20261224060046_phase6_admin_invoice_rpc_security.sql`
12. `20261224060539_phase6_invoice_rpc_service_only.sql`
13. `20261224060915_phase6_invoice_manual_issue_and_snapshot_lock.sql`
14. `20261224062315_phase7_delhivery_shipping.sql`
15. `20261224063309_phase8_whatsapp_transactional_notifications.sql`
16. `20261224063825_phase8_notification_worker_safety.sql`
17. `20261224085907_phase9_customisation_intake.sql`
18. `20261224091058_phase9_customisation_admin_atomic_update.sql`

There are no outstanding repository migration files to apply to this current project as of this read-back. Do not create a replacement project or replay these migrations merely to change organization ownership.

## Current database and Storage inventory

- 29 public application tables; **RLS enabled on all 29**.
- Six application Storage buckets:
  - `product-media` — public, 10 MB, JPEG/PNG/WebP.
  - `payment-proofs` — private, 5 MB, JPEG/PNG/WebP/PDF.
  - `store-private` — private, 10 MB, JPEG/PNG/WebP/PDF.
  - `invoice-documents` — private, 5 MB, PDF.
  - `shipment-labels` — private, 5 MB, PDF.
  - `customisation-files` — private, 3 MB, JPEG/PNG/WebP/PDF.
- Storage object policies were read back: product media has public read and admin write; private buckets are protected by authenticated/admin policies.
- Four base collection rows exist.
- Products, variants, Supabase Auth users, `store_admins`, shipping serviceability rules, UPI profiles and orders are currently zero. No saleable product or business settings were fabricated.
- No Supabase Edge Functions are deployed.
- No `pg_cron` jobs are present. The WhatsApp outbox is intended to be dispatched by the separate Cloudflare Cron Worker in `cloudflare/avelia-notification-dispatcher/`.

## Security read-back

- All 29 public application tables have RLS enabled.
- The public-function privilege audit found no `anon` EXECUTE grants.
- Checkout creation, customer payment-reference, token tracking, invoice retrieval and notification queue RPCs are restricted to `service_role`; administrative RPCs are granted to `authenticated` and enforce the app's database-backed admin checks.
- Storage read-back shows the customer payment proofs, invoice documents, shipment labels, store-private files and customisation reference bucket are not public.
- The Supabase security, performance and health checks completed with no warning-level or critical findings in the latest read-back. Informational unused-index notices may appear before the database has production traffic.
- The `postgres` role's future-object defaults were hardened. Supabase platform-owned `supabase_admin` defaults cannot be altered through this project's SQL connection; application migrations create their objects as `postgres` with explicit grants. Revisit this platform-owned default ACL during a future security review rather than attempting unsupported changes.

## Application integration and required secrets

The Next.js application uses `@supabase/ssr` for browser/server sessions and the publishable key for normal user-scoped operations. The `service_role`-equivalent project Secret key is used only in server-only modules and must never be exposed as a `NEXT_PUBLIC_` value.

Required runtime variables:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `SUPABASE_SECRET_KEY` (server-only)

The server-only `SUPABASE_SECRET_KEY` was not configured in the current Vercel environment during the last documented read-back. Configure the client-approved current Supabase Secret key in the Cloudflare storefront Worker after the client account is connected. Until then, checkout, payment-reference submission, proof upload, invoice generation and token-based server routes must remain fail-closed.

Never add keys, passwords, webhook secrets, UPI QR payloads or customer data to this repository.

## Client transfer checklist

1. Client creates the new Supabase account/organization, selects and confirms the plan/billing, and invites the source project Owner account as a Developer.
2. Verify the target organization membership before starting the transfer.
3. Transfer only project ref `etbdmiauzlmxywfgfukd` from `rahul-dev-builds` to the client organization.
4. After transfer, confirm the project is `ACTIVE_HEALTHY`, the ref and URL remain unchanged, and verify that target-org access/billing applies.
5. Re-authorize any organization-scoped integrations or management tokens against the target organization; source-organization-scoped tokens stop working after transfer.
6. Verify project API URL and publishable key; provision the client's Auth user and exact `store_admins` owner row only after confirming their intended owner email.
7. Set the server-only secret in the Cloudflare storefront environment and run authenticated admin, RLS, checkout, storage and webhook UAT before activation.

A project transfer preserves the database, Auth users/sessions, Storage, project ref, API URL and keys; it does not copy data to a new database or change the region. Target-org plan features, member roles and billing apply after transfer. Check the target plan's compatibility before confirming.
