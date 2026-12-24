# Avelia Bloom — Supabase backend workspace

## Project discovery and current activation decision — 24 December 2026

A Supabase project named **Avelia-Bloom** has been created and is reachable:

- Project ref: `etbdmiauzlmxywfgfukd`
- Organization: `rahul-dev-builds`
- Current region: `eu-west-1` (Europe West / Ireland)
- Database: PostgreSQL 17.12
- Platform status: `ACTIVE_HEALTHY`

**Region decision:** The owner selected the current `eu-west-1` region through Supabase's Auto region scan and identified APAC as another available choice. For the current project, retain this existing region; do not create a Mumbai replacement or change projects as part of Phase 1–3. Supabase regions cannot be changed in place. Revisit relocation only if later latency/performance measurements justify a separate migration.

Read-only inspection of the current project found:

- No custom tables in `public`, no migrations, no storage buckets, no Edge Functions and no development branches.
- Supabase platform security, performance and health checks returned no reported issues.
- Read-only inspection of `pg_default_acl` confirmed broad default grants for `anon`, `authenticated` and `service_role` on future public tables, sequences and functions, for objects created by both `postgres` and `supabase_admin`. These are future-object defaults; no custom objects currently exist. Before Phase 4's first application migration, harden the defaults and give each table/function only explicit least-privilege grants.
- No application schema or customer data was found in the project.

For Phase 1–3 and until the Phase 4 activation gate:
- Retain the current Auto-selected project; do not create a replacement or apply the Phase 4/5 schema drafts yet.
- Do not add project URLs, publishable keys, secret keys, service-role keys, database passwords, or Auth user IDs to Git.
- Do not claim that Auth, application RLS, Storage, migrations, or admin CRUD are active.
- Keep the schema/design assets reviewable in this repository and re-check current Supabase docs before activation.

## Phase 1–3 database boundary

The Phase 1–3 storefront uses typed repository-side definitions in `lib/catalogue.ts`. These phases do not include customer accounts, order writes, admin persistence or a live catalogue API, so **no Phase 1–3 database migration is required**. Keep the hosted `public` schema empty rather than creating placeholder tables. The operational relational model starts in Phase 4 and checkout-specific additions start in Phase 5.

## Current files

- `drafts/phase4_store_schema.sql` — initial relational model and RLS policy design. It is a **draft**, not a generated migration and has not been executed against Postgres.
- The SQL draft intentionally does not seed sample products or create a Storage bucket. Product data, media paths, policies, and owner roles require approved values and project-specific verification.

## Target architecture

- Frontend: the existing standalone Next.js App Router application.
- Backend/database: Supabase Postgres, Auth, Storage and Row Level Security.
- Admin sign-in: Supabase Auth using cookie-based SSR sessions.
- Authorization: a database role record in `public.store_admins`, checked server-side and enforced again by RLS. Never use user-editable Auth `user_metadata` as an authorization source.
- Public read: active collection/product/variant/media records and explicitly public settings only.
- Private data: orders, addresses, UPI references, payment proofs, shipments, carrier events and admin audit records.
- Secrets: use the publishable key in browser-safe configuration. Keep secret/service-role credentials server-only; prefer the signed-in user's RLS-scoped client for normal admin operations.

For Next.js SSR, use `@supabase/ssr` with cookie storage. A server-side auth decision must verify the user with Supabase (for example, `getUser()` / `getClaims()` as documented for the installed release), not rely on an unverified client session object.

## Schema design included in the draft

- Admin membership: `store_admins` (owner/admin roles; no public self-enrolment policy).
- Catalogue: `store_categories`, `store_products`, `product_variants`, `product_media`, `product_collections`.
- Inventory: `inventory_movements` as an append-only record of quantity adjustments.
- Orders: `orders` and immutable product/variant snapshots in `order_items`.
- Payments: `payments` with separate verification state and private UTR/proof fields.
- Fulfilment: `shipments` and `shipment_events`.
- Store content/settings: `store_settings` with an explicit public/private visibility flag.
- Accountability: `admin_audit_log`.

The draft enables RLS on every table, defines explicit policies and grants, prevents anonymous reads of operational records, and keeps the admin predicate in a non-exposed `private` schema. It has not yet been database-tested; the policies must be verified using anon, non-admin authenticated, and admin sessions before release.

## Phase 4 schema activation steps

1. Install and inspect the current Supabase CLI using `supabase --help` and `supabase --version`. The CLI v3 command defaults differ from earlier versions; do not assume hosted commands target the intended project.
2. Initialise the local Supabase workspace, create a migration using `supabase migration new phase4_store_core`, and copy in the reviewed SQL from the draft.
3. Run the local Supabase stack and apply/reset the migration locally. Fix SQL errors and verify the security policies before linking to the hosted project.
4. Add the approved project URL and publishable key to deployment environment settings; keep any secret key server-side only.
5. Provision the owner's Auth user, add that exact user ID to `store_admins` through a trusted owner workflow, and test the admin path.
6. Only after explicit owner approval and successful local migration/RLS tests, link this existing Avelia project and push the verified migration to the hosted database.
7. Generate the TypeScript database types from the live schema and integrate the SSR clients and protected admin workspace.

## Verification matrix for the activation phase

| Session | Catalogue read | Orders read | Admin writes |
| --- | --- | --- | --- |
| Anonymous | Active records only | Denied | Denied |
| Authenticated non-admin | Active records only | Denied | Denied |
| Authenticated owner/admin | Active and draft records | Allowed | Allowed by RLS |
| Unauthenticated signup | No admin role granted | Denied | Denied |

Additional tests must cover: self-promotion attempts, cross-role access, inactive product/media leakage, non-public settings, UTR and address exposure, stock-adjustment audit history, and direct Data API requests (not only UI hiding).
