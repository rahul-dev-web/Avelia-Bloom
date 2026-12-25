begin;
create or replace function public.admin_reorder_product_media(p_product_id uuid, p_media_ids uuid[])
returns void
language plpgsql
security invoker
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
commit;