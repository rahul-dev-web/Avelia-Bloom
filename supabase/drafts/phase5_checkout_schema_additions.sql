-- Avelia Bloom Phase 5 checkout schema additions
-- STATUS: DESIGN DRAFT ONLY. NOT a generated Supabase migration.
-- Apply this draft only after the Phase 4 base schema has been reviewed and
-- converted into a CLI-generated migration. Test on local Postgres/Supabase
-- before any hosted deployment. No project is linked and no SQL was executed.
--
-- Purpose:
--   * persist idempotency claims and resulting orders;
--   * reserve inventory with an explicit expiry/release lifecycle;
--   * model owner-approved PIN-code shipping rules;
--   * hold manually verified UPI settings server-side;
--   * prevent duplicate payment references within a configured account scope;
--   * support public tracking-token expiry/revocation without storing raw tokens.
--
-- Security boundary:
--   * RLS is enabled on all added tables.
--   * Only store admins receive authenticated SELECT policies.
--   * No anon grants or customer INSERT/UPDATE policies are created.
--   * A future server-only checkout transaction or tightly scoped database
--     function must own all writes. Do not use browser-supplied totals.
--
-- Prerequisite: run after supabase/drafts/phase4_store_schema.sql.
-- Keep this file separate from supabase/migrations until backend activation.

begin;

-- ---------------------------------------------------------------------------
-- Order tracking token lifecycle
-- ---------------------------------------------------------------------------

alter table public.orders
  add column if not exists public_tracking_token_issued_at timestamptz,
  add column if not exists public_tracking_token_expires_at timestamptz,
  add column if not exists public_tracking_token_revoked_at timestamptz,
  add column if not exists public_tracking_token_version integer not null default 1;

do $block$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_tracking_token_version_positive'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_tracking_token_version_positive
      check (public_tracking_token_version > 0);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conname = 'orders_tracking_token_expiry_after_issue'
      and conrelid = 'public.orders'::regclass
  ) then
    alter table public.orders
      add constraint orders_tracking_token_expiry_after_issue
      check (
        public_tracking_token_expires_at is null
        or public_tracking_token_issued_at is null
        or public_tracking_token_expires_at > public_tracking_token_issued_at
      );
  end if;
end;
$block$;

-- public_tracking_token_hash already exists in the Phase 4 draft and must
-- contain only a cryptographic hash. The raw bearer token is returned once.

-- ---------------------------------------------------------------------------
-- Checkout idempotency
-- ---------------------------------------------------------------------------

create table if not exists public.checkout_requests (
  id uuid primary key default gen_random_uuid(),
  idempotency_key uuid not null unique,
  request_fingerprint text not null
    check (request_fingerprint ~ '^[0-9a-f]{64}$'),
  request_state text not null default 'processing'
    check (request_state in ('processing', 'completed')),
  order_id uuid unique references public.orders (id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint checkout_requests_state_order_check
    check (
      (request_state = 'processing' and order_id is null)
      or (request_state = 'completed' and order_id is not null)
    )
);

create index if not exists checkout_requests_created_idx
  on public.checkout_requests (created_at desc);

-- The checkout transaction must insert/lock this row inside the same
-- transaction as order creation. A failed transaction must roll back the
-- claim. Same key + same fingerprint returns the existing order; same key +
-- different fingerprint returns 409. Never persist a raw tracking token in
-- this table or in a cached response.

-- ---------------------------------------------------------------------------
-- Inventory reservations
-- ---------------------------------------------------------------------------

create table if not exists public.inventory_reservations (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete restrict,
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  quantity integer not null check (quantity between 1 and 99),
  reservation_status text not null default 'reserved'
    check (reservation_status in ('reserved', 'consumed', 'released', 'expired')),
  expires_at timestamptz not null,
  consumed_at timestamptz,
  released_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (order_id, variant_id),
  constraint inventory_reservation_terminal_timestamp_check
    check (
      (reservation_status <> 'consumed' or consumed_at is not null)
      and (reservation_status <> 'released' or released_at is not null)
    )
);

create index if not exists inventory_reservations_variant_state_expiry_idx
  on public.inventory_reservations (variant_id, reservation_status, expires_at);

create index if not exists inventory_reservations_order_state_idx
  on public.inventory_reservations (order_id, reservation_status);

-- Availability calculations count only rows where reservation_status =
-- 'reserved' AND expires_at > now(). A scheduled cleanup is still required to
-- mark expired rows and release reservations operationally. Do not assume a
-- scheduler exists before Phase 10 activation.

-- ---------------------------------------------------------------------------
-- Shipping serviceability and rates (owner-managed; no seed data)
-- ---------------------------------------------------------------------------

create table if not exists public.shipping_serviceability_rules (
  pincode text primary key
    check (pincode ~ '^[0-9]{6}$'),
  is_serviceable boolean not null default false,
  shipping_fee_paise bigint not null check (shipping_fee_paise >= 0),
  free_shipping_min_order_paise bigint
    check (
      free_shipping_min_order_paise is null
      or free_shipping_min_order_paise >= 0
    ),
  is_active boolean not null default false,
  effective_from timestamptz,
  effective_until timestamptz,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint shipping_rules_effective_window_check
    check (
      effective_until is null
      or effective_from is null
      or effective_until > effective_from
    )
);

create index if not exists shipping_rules_active_window_idx
  on public.shipping_serviceability_rules (is_active, effective_from, effective_until);

-- No rows are seeded. A missing, inactive, or out-of-window rule means that
-- checkout must fail closed; the app must never infer free shipping or guess a
-- serviceable PIN code. Confirm whether one rate per PIN is sufficient before
-- implementing a carrier/weight/zone-based rate engine.

-- ---------------------------------------------------------------------------
-- Owner-verified manual UPI configuration (server-only reads)
-- ---------------------------------------------------------------------------

create table if not exists public.upi_payment_profiles (
  singleton_key boolean primary key default true check (singleton_key),
  payee_name text not null check (length(btrim(payee_name)) > 0),
  upi_id text not null check (length(btrim(upi_id)) > 0),
  qr_storage_path text not null check (length(btrim(qr_storage_path)) > 0),
  customer_instructions text not null default '',
  is_enabled boolean not null default false,
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint upi_profile_enable_requires_verification
    check (
      not is_enabled
      or (verified_by is not null and verified_at is not null)
    )
);

-- The QR storage path is private metadata. A future server endpoint must
-- create a short-lived URL only after checking that the profile is enabled
-- and verified. Do not make the storage bucket public or expose this path.

-- ---------------------------------------------------------------------------
-- Payment-reference deduplication
-- ---------------------------------------------------------------------------

alter table public.payments
  add column if not exists reference_scope text;

do $block$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'payments_reference_scope_check'
      and conrelid = 'public.payments'::regclass
  ) then
    alter table public.payments
      add constraint payments_reference_scope_check
      check (
        (reference is null and reference_scope is null)
        or (
          reference is not null
          and length(btrim(reference)) > 0
          and reference_scope is not null
          and length(btrim(reference_scope)) > 0
        )
      );
  end if;
end;
$block$;

create unique index if not exists payments_reference_scope_unique
  on public.payments (reference_scope, lower(btrim(reference)))
  where reference is not null
    and payment_status in ('submitted', 'verified');

-- reference_scope must identify the receiving payment account/provider scope
-- configured by the owner. Do not derive it from untrusted client input.
-- Rejected references may be retained for audit but do not block a later
-- legitimate payment claim unless the owner/provider rules require it.

-- ---------------------------------------------------------------------------
-- RLS and minimal admin visibility
-- ---------------------------------------------------------------------------

alter table public.checkout_requests enable row level security;
alter table public.inventory_reservations enable row level security;
alter table public.shipping_serviceability_rules enable row level security;
alter table public.upi_payment_profiles enable row level security;

drop policy if exists checkout_requests_admin_read on public.checkout_requests;
create policy checkout_requests_admin_read
  on public.checkout_requests for select to authenticated
  using ((select private.is_store_admin()));

drop policy if exists inventory_reservations_admin_read on public.inventory_reservations;
create policy inventory_reservations_admin_read
  on public.inventory_reservations for select to authenticated
  using ((select private.is_store_admin()));

drop policy if exists shipping_rules_admin_read on public.shipping_serviceability_rules;
create policy shipping_rules_admin_read
  on public.shipping_serviceability_rules for select to authenticated
  using ((select private.is_store_admin()));

drop policy if exists upi_profiles_admin_read on public.upi_payment_profiles;
create policy upi_profiles_admin_read
  on public.upi_payment_profiles for select to authenticated
  using ((select private.is_store_admin()));

grant select on
  public.checkout_requests,
  public.inventory_reservations,
  public.shipping_serviceability_rules,
  public.upi_payment_profiles
to authenticated;

-- Intentionally no anon grants and no authenticated DML grants on these
-- operational tables. The eventual checkout transaction must use a narrowly
-- scoped server-only write path and must be tested with RLS enabled.

commit;
