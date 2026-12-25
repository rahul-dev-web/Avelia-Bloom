begin;

create table if not exists public.order_status_events (
  id uuid primary key default gen_random_uuid(),
  order_id uuid not null references public.orders(id) on delete cascade,
  event_type text not null check (event_type in ('order_placed','order_status','payment_status')),
  from_status text,
  to_status text not null,
  event_description text not null default '',
  event_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists order_status_events_order_timeline_idx
  on public.order_status_events(order_id, event_at asc, created_at asc);

alter table public.order_status_events enable row level security;
revoke all on table public.order_status_events from public, anon, authenticated;
grant select on table public.order_status_events to authenticated;
drop policy if exists order_status_events_admin_read on public.order_status_events;
create policy order_status_events_admin_read
  on public.order_status_events for select to authenticated
  using ((select private.is_store_admin()));

create or replace function private.capture_order_status_event()
returns trigger
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_description text;
begin
  if tg_op = 'INSERT' then
    insert into public.order_status_events(
      order_id, event_type, from_status, to_status, event_description, event_at
    ) values (
      new.id, 'order_placed', null, new.order_status,
      'Your order has been placed. Payment confirmation will appear here when verified.',
      new.created_at
    );
    if new.payment_status <> 'pending' then
      v_description := case new.payment_status
        when 'submitted' then 'Payment details were submitted.'
        when 'verified' then 'Payment was verified.'
        when 'rejected' then 'The payment attempt was rejected.'
        when 'refunded' then 'The payment was refunded.'
        else 'Payment status was updated.'
      end;
      insert into public.order_status_events(
        order_id, event_type, from_status, to_status, event_description, event_at
      ) values (new.id, 'payment_status', null, new.payment_status, v_description, new.created_at);
    end if;
    return new;
  end if;

  if new.order_status is distinct from old.order_status then
    v_description := case new.order_status
      when 'paid' then 'Payment verification completed and the order is confirmed.'
      when 'processing' then 'The store has started preparing your order.'
      when 'shipped' then 'The store recorded that the order was handed to the carrier.'
      when 'delivered' then 'The store recorded the order as delivered.'
      when 'cancelled' then 'The store recorded that the order was cancelled.'
      when 'refund_pending' then 'The store started reviewing a refund.'
      when 'refunded' then 'The store recorded the refund as completed.'
      else 'The order status was updated.'
    end;
    insert into public.order_status_events(
      order_id, event_type, from_status, to_status, event_description, event_at
    ) values (
      new.id, 'order_status', old.order_status, new.order_status,
      v_description, coalesce(new.updated_at, now())
    );
  end if;

  if new.payment_status is distinct from old.payment_status then
    v_description := case new.payment_status
      when 'submitted' then 'Payment details were submitted.'
      when 'verified' then 'Payment was verified.'
      when 'rejected' then 'The payment attempt was rejected.'
      when 'refunded' then 'The payment was refunded.'
      else 'Payment status was updated.'
    end;
    insert into public.order_status_events(
      order_id, event_type, from_status, to_status, event_description, event_at
    ) values (
      new.id, 'payment_status', old.payment_status, new.payment_status,
      v_description, coalesce(new.updated_at, now())
    );
  end if;
  return new;
end;
$function$;

revoke all on function private.capture_order_status_event() from public, anon, authenticated;
drop trigger if exists capture_order_status_event on public.orders;
create trigger capture_order_status_event
  after insert or update on public.orders
  for each row execute function private.capture_order_status_event();

insert into public.order_status_events(order_id, event_type, from_status, to_status, event_description, event_at)
select o.id, 'order_placed', null, o.order_status,
  'Your order has been placed. Payment confirmation will appear here when verified.',
  o.created_at
from public.orders o
where not exists (
  select 1 from public.order_status_events e
  where e.order_id = o.id and e.event_type = 'order_placed'
);

insert into public.order_status_events(order_id, event_type, from_status, to_status, event_description, event_at)
select o.id, 'order_status', null, o.order_status,
  'Current order status when timeline tracking was enabled.',
  now()
from public.orders o
where not exists (
  select 1 from public.order_status_events e
  where e.order_id = o.id and e.event_type = 'order_status'
);

insert into public.order_status_events(order_id, event_type, from_status, to_status, event_description, event_at)
select o.id, 'payment_status', null, o.payment_status,
  'Current payment status when timeline tracking was enabled.',
  now()
from public.orders o
where not exists (
  select 1 from public.order_status_events e
  where e.order_id = o.id and e.event_type = 'payment_status'
);

create or replace function public.admin_reorder_product_media(p_product_id uuid, p_media_ids uuid[])
returns void
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_actor uuid := auth.uid();
  v_count integer;
begin
  if v_actor is null or not (select private.is_store_admin()) then
    raise exception 'FORBIDDEN' using errcode = '42501';
  end if;
  if p_product_id is null or p_media_ids is null then
    raise exception 'INVALID_MEDIA_ORDER' using errcode = '22023';
  end if;

  select count(*) into v_count
  from public.product_media where product_id = p_product_id;

  if coalesce(array_length(p_media_ids, 1), 0) <> v_count
    or (select count(distinct requested.media_id) from unnest(p_media_ids) as requested(media_id)) <> v_count
    or exists (
      select 1
      from unnest(p_media_ids) as requested(media_id)
      where not exists (
        select 1 from public.product_media pm
        where pm.id = requested.media_id and pm.product_id = p_product_id
      )
    ) then
    raise exception 'INVALID_MEDIA_ORDER' using errcode = '22023';
  end if;

  update public.product_media pm
  set sort_order = ordered.position - 1
  from unnest(p_media_ids) with ordinality as ordered(media_id, position)
  where pm.id = ordered.media_id and pm.product_id = p_product_id;

  insert into public.admin_audit_log(actor_user_id, action, entity_type, entity_id, details)
  values (
    v_actor, 'product_media.reordered', 'store_product', p_product_id::text,
    jsonb_build_object('media_ids', to_jsonb(p_media_ids))
  );
end;
$function$;

revoke all on function public.admin_reorder_product_media(uuid, uuid[]) from public, anon;
grant execute on function public.admin_reorder_product_media(uuid, uuid[]) to authenticated;

create or replace function public.get_order_status_by_token(p_tracking_token_hash text)
returns jsonb
language sql
security definer
set search_path = ''
as $function$
  select case when o.id is null then null else jsonb_build_object(
    'order_number', o.order_number,
    'order_status', o.order_status,
    'payment_status', o.payment_status,
    'created_at', o.created_at,
    'total_paise', o.total_paise,
    'currency', o.currency,
    'gateway_review_required', coalesce((
      select p.gateway_review_required from public.payments p
      where p.order_id = o.id order by p.created_at desc limit 1
    ), false),
    'razorpay_payment_status', (
      select p.razorpay_payment_status from public.payments p
      where p.order_id = o.id order by p.created_at desc limit 1
    ),
    'order_timeline', coalesce((
      select jsonb_agg(jsonb_build_object(
        'type', e.event_type,
        'from_status', e.from_status,
        'to_status', e.to_status,
        'description', e.event_description,
        'at', e.event_at
      ) order by e.event_at asc, e.created_at asc)
      from public.order_status_events e where e.order_id = o.id
    ), '[]'::jsonb),
    'shipments', coalesce((
      select jsonb_agg(jsonb_build_object(
        'carrier', s.carrier,
        'shipment_status', s.shipment_status,
        'awb', s.awb,
        'tracking_url', case when s.awb is null then null
          else 'https://www.delhivery.com/track/package/' || s.awb end,
        'events', coalesce((
          select jsonb_agg(jsonb_build_object(
            'status', e.event_status, 'description', e.event_description, 'at', e.event_at
          ) order by e.event_at desc)
          from public.shipment_events e where e.shipment_id = s.id
        ), '[]'::jsonb)
      ) order by s.created_at desc)
      from public.shipments s
      where s.order_id = o.id and s.creation_status = 'created'
    ), '[]'::jsonb)
  ) end
  from public.orders o
  where o.public_tracking_token_hash = p_tracking_token_hash
    and o.public_tracking_token_revoked_at is null
    and o.public_tracking_token_expires_at > now()
    and p_tracking_token_hash ~ '^[0-9a-f]{64}$';
$function$;

revoke all on function public.get_order_status_by_token(text) from public, anon, authenticated;
grant execute on function public.get_order_status_by_token(text) to service_role;

notify pgrst, 'reload schema';
commit;
