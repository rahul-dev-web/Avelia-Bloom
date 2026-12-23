-- Avelia Bloom Phase 4 store schema design draft
-- STATUS: DRAFT ONLY. This file is not a generated Supabase migration.
-- Do not apply it directly to a hosted database. When the owner provisions the
-- Avelia Supabase project, create a real migration with:
--   supabase migration new phase4_store_core
-- Copy the reviewed SQL into that generated migration, test locally, then apply
-- it to the hosted project only after the owner authorizes the deployment.
--
-- Security model:
--   * Public visitors can SELECT published catalogue content only.
--   * Only users explicitly listed in store_admins can access admin data.
--   * Admin membership is provisioned out-of-band; users cannot self-promote.
--   * Orders, addresses, UTRs, payment proofs and carrier payloads are admin-only.
--   * Public order tracking must use a separate verified server-side token flow
--     in the later checkout/tracking phases; there is no public orders policy.

create schema if not exists private;
revoke all on schema private from public;
grant usage on schema private to authenticated;

-- ---------------------------------------------------------------------------
-- Admin membership. Add the first owner only after Auth is configured and the
-- owner has supplied the exact Supabase Auth user ID.
-- ---------------------------------------------------------------------------

create table public.store_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  role text not null check (role in ('owner', 'admin')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Catalogue
-- ---------------------------------------------------------------------------

create table public.store_categories (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  title text not null,
  description text not null default '',
  menu_description text not null default '',
  category_kind text not null default 'products'
    check (category_kind in ('products', 'customisation')),
  classification_note text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.store_products (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  description text not null default '',
  publication_status text not null default 'draft'
    check (publication_status in ('draft', 'active', 'archived')),
  seo_title text,
  seo_description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.product_variants (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.store_products (id) on delete cascade,
  sku text,
  label text not null,
  colour text,
  design text,
  price_paise bigint check (price_paise is null or price_paise >= 0),
  compare_at_price_paise bigint
    check (compare_at_price_paise is null or compare_at_price_paise >= 0),
  inventory_quantity integer not null default 0 check (inventory_quantity >= 0),
  inventory_mode text not null default 'tracked'
    check (inventory_mode in ('tracked', 'made_to_order', 'untracked')),
  low_stock_threshold integer not null default 3
    check (low_stock_threshold >= 0),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (id, product_id)
);

create unique index product_variants_sku_unique
  on public.product_variants (sku)
  where sku is not null;

create table public.product_media (
  id uuid primary key default gen_random_uuid(),
  product_id uuid not null references public.store_products (id) on delete cascade,
  variant_id uuid,
  storage_path text not null,
  alt_text text not null,
  media_kind text not null default 'other'
    check (media_kind in ('front', 'back', 'detail', 'lifestyle', 'other')),
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  constraint product_media_variant_product_fk
    foreign key (variant_id, product_id)
    references public.product_variants (id, product_id)
    on delete cascade
);

create table public.product_collections (
  product_id uuid not null references public.store_products (id) on delete cascade,
  category_id uuid not null references public.store_categories (id) on delete cascade,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key (product_id, category_id)
);

-- ---------------------------------------------------------------------------
-- Orders and operations. Customer checkout writes are intentionally not opened
-- to anon/authenticated; Phase 5 will add a validated server-side order path.
-- ---------------------------------------------------------------------------

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  order_number text not null unique,
  public_tracking_token_hash text not null unique,
  customer_name text not null,
  customer_phone text not null,
  customer_email text,
  shipping_address jsonb not null,
  shipping_pincode text not null,
  order_status text not null default 'pending_payment'
    check (order_status in (
      'pending_payment', 'paid', 'processing', 'shipped', 'delivered',
      'cancelled', 'refund_pending', 'refunded'
    )),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'submitted', 'verified', 'rejected', 'refunded')),
  subtotal_paise bigint not null check (subtotal_paise >= 0),
  discount_paise bigint not null default 0 check (discount_paise >= 0),
  shipping_paise bigint not null default 0 check (shipping_paise >= 0),
  total_paise bigint not null check (total_paise >= 0),
  currency text not null default 'INR' check (currency = 'INR'),
  customer_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.order_items (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  product_id uuid references public.store_products (id) on delete set null,
  variant_id uuid references public.product_variants (id) on delete set null,
  product_name_snapshot text not null,
  product_slug_snapshot text not null,
  variant_label_snapshot text not null,
  sku_snapshot text,
  colour_snapshot text,
  design_snapshot text,
  unit_price_paise bigint not null check (unit_price_paise >= 0),
  quantity integer not null check (quantity > 0),
  line_total_paise bigint not null check (line_total_paise >= 0),
  created_at timestamptz not null default now()
);

create table public.payments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  method text not null default 'upi_manual'
    check (method in ('upi_manual', 'payment_gateway')),
  payment_status text not null default 'pending'
    check (payment_status in ('pending', 'submitted', 'verified', 'rejected', 'refunded')),
  amount_paise bigint not null check (amount_paise >= 0),
  reference text,
  proof_storage_path text,
  verified_by uuid references auth.users (id) on delete set null,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.shipments (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders (id) on delete cascade,
  carrier text not null default 'delhivery',
  shipment_type text not null default 'outbound'
    check (shipment_type in ('outbound', 'return')),
  awb text,
  shipment_status text not null default 'pending'
    check (shipment_status in (
      'pending', 'created', 'picked_up', 'in_transit', 'out_for_delivery',
      'delivered', 'failed', 'cancelled', 'returned'
    )),
  label_storage_path text,
  provider_reference text,
  provider_metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index shipments_awb_unique
  on public.shipments (carrier, awb)
  where awb is not null;

create table public.shipment_events (
  id uuid primary key default gen_random_uuid(),
  shipment_id uuid not null references public.shipments (id) on delete cascade,
  provider_event_code text,
  event_status text not null,
  event_description text not null default '',
  event_at timestamptz not null,
  provider_payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Inventory and owner-managed store settings
-- ---------------------------------------------------------------------------

create table public.inventory_movements (
  id uuid primary key default gen_random_uuid(),
  variant_id uuid not null references public.product_variants (id) on delete restrict,
  quantity_delta integer not null check (quantity_delta <> 0),
  quantity_before integer not null check (quantity_before >= 0),
  quantity_after integer not null check (quantity_after >= 0),
  reason text not null,
  actor_user_id uuid not null references auth.users (id) on delete restrict,
  created_at timestamptz not null default now(),
  constraint inventory_movement_math_check
    check (quantity_after = quantity_before + quantity_delta)
);

create table public.store_settings (
  setting_key text primary key,
  setting_value jsonb not null,
  is_public boolean not null default false,
  updated_by uuid references auth.users (id) on delete set null,
  updated_at timestamptz not null default now()
);

create table public.admin_audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid not null references auth.users (id) on delete restrict,
  action text not null,
  entity_type text not null,
  entity_id text,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Admin predicate. SECURITY DEFINER is confined to a non-exposed schema,
-- has an empty search_path, accepts no caller input, returns only a boolean,
-- and is executable only by authenticated sessions.
-- ---------------------------------------------------------------------------

create or replace function private.is_store_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $function$
  select exists (
    select 1
    from public.store_admins as admin
    where admin.user_id = (select auth.uid())
      and admin.role in ('owner', 'admin')
  );
$function$;

revoke all on function private.is_store_admin() from public;
revoke all on function private.is_store_admin() from anon;
grant execute on function private.is_store_admin() to authenticated;

-- ---------------------------------------------------------------------------
-- Indexes used by catalogue, admin order lists and operational screens
-- ---------------------------------------------------------------------------

create index store_products_status_created_idx
  on public.store_products (publication_status, created_at desc);
create index product_variants_product_active_idx
  on public.product_variants (product_id, is_active);
create index product_media_product_sort_idx
  on public.product_media (product_id, sort_order);
create index product_collections_category_sort_idx
  on public.product_collections (category_id, sort_order);
create index orders_status_created_idx
  on public.orders (order_status, created_at desc);
create index orders_payment_status_created_idx
  on public.orders (payment_status, created_at desc);
create index orders_phone_idx on public.orders (customer_phone);
create index order_items_order_idx on public.order_items (order_id);
create index payments_order_created_idx on public.payments (order_id, created_at desc);
create index shipments_order_created_idx on public.shipments (order_id, created_at desc);
create index shipment_events_timeline_idx on public.shipment_events (shipment_id, event_at desc);
create index inventory_movements_variant_created_idx
  on public.inventory_movements (variant_id, created_at desc);
create index admin_audit_log_created_idx on public.admin_audit_log (created_at desc);

-- ---------------------------------------------------------------------------
-- RLS. Every public-schema table is protected. Public SELECT is limited to
-- active catalogue rows and explicitly public settings. Operational/customer
-- data is visible only to store admins.
-- ---------------------------------------------------------------------------

alter table public.store_admins enable row level security;
alter table public.store_categories enable row level security;
alter table public.store_products enable row level security;
alter table public.product_variants enable row level security;
alter table public.product_media enable row level security;
alter table public.product_collections enable row level security;
alter table public.orders enable row level security;
alter table public.order_items enable row level security;
alter table public.payments enable row level security;
alter table public.shipments enable row level security;
alter table public.shipment_events enable row level security;
alter table public.inventory_movements enable row level security;
alter table public.store_settings enable row level security;
alter table public.admin_audit_log enable row level security;

create policy store_admins_read_self_or_admin
  on public.store_admins for select to authenticated
  using (user_id = (select auth.uid()) or (select private.is_store_admin()));

create policy store_categories_public_read
  on public.store_categories for select to anon, authenticated
  using (is_active);
create policy store_categories_admin_manage
  on public.store_categories for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));

create policy store_products_public_read
  on public.store_products for select to anon, authenticated
  using (publication_status = 'active');
create policy store_products_admin_manage
  on public.store_products for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));

create policy product_variants_public_read
  on public.product_variants for select to anon, authenticated
  using (
    is_active
    and exists (
      select 1 from public.store_products as product
      where product.id = product_variants.product_id
        and product.publication_status = 'active'
    )
  );
create policy product_variants_admin_manage
  on public.product_variants for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));

create policy product_media_public_read
  on public.product_media for select to anon, authenticated
  using (
    exists (
      select 1 from public.store_products as product
      where product.id = product_media.product_id
        and product.publication_status = 'active'
    )
    and (
      product_media.variant_id is null
      or exists (
        select 1 from public.product_variants as variant
        where variant.id = product_media.variant_id and variant.is_active
      )
    )
  );
create policy product_media_admin_manage
  on public.product_media for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));

create policy product_collections_public_read
  on public.product_collections for select to anon, authenticated
  using (
    exists (
      select 1 from public.store_products as product
      where product.id = product_collections.product_id
        and product.publication_status = 'active'
    )
    and exists (
      select 1 from public.store_categories as category
      where category.id = product_collections.category_id
        and category.is_active
    )
  );
create policy product_collections_admin_manage
  on public.product_collections for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));

create policy orders_admin_only
  on public.orders for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));
create policy order_items_admin_only
  on public.order_items for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));
create policy payments_admin_only
  on public.payments for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));
create policy shipments_admin_only
  on public.shipments for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));
create policy shipment_events_admin_only
  on public.shipment_events for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));

create policy inventory_movements_admin_read
  on public.inventory_movements for select to authenticated
  using ((select private.is_store_admin()));
create policy inventory_movements_admin_insert
  on public.inventory_movements for insert to authenticated
  with check (
    (select private.is_store_admin())
    and actor_user_id = (select auth.uid())
  );

create policy store_settings_public_read
  on public.store_settings for select to anon, authenticated
  using (is_public);
create policy store_settings_admin_manage
  on public.store_settings for all to authenticated
  using ((select private.is_store_admin()))
  with check ((select private.is_store_admin()));

create policy admin_audit_log_admin_read
  on public.admin_audit_log for select to authenticated
  using ((select private.is_store_admin()));
create policy admin_audit_log_admin_insert
  on public.admin_audit_log for insert to authenticated
  with check (
    (select private.is_store_admin())
    and actor_user_id = (select auth.uid())
  );

-- ---------------------------------------------------------------------------
-- Explicit Data API grants. Grants decide whether the API can reach a table;
-- RLS above decides which rows are visible. Do not rely on project defaults.
-- ---------------------------------------------------------------------------

grant usage on schema public to anon, authenticated;

grant select on
  public.store_categories,
  public.store_products,
  public.product_variants,
  public.product_media,
  public.product_collections,
  public.store_settings
to anon;

grant select, insert, update, delete on
  public.store_admins,
  public.store_categories,
  public.store_products,
  public.product_variants,
  public.product_media,
  public.product_collections,
  public.orders,
  public.order_items,
  public.payments,
  public.shipments,
  public.shipment_events,
  public.inventory_movements,
  public.store_settings,
  public.admin_audit_log
to authenticated;

-- Admin membership has no API write policy: provision the first owner and any
-- future admins only through a trusted project-owner workflow, never signup.
