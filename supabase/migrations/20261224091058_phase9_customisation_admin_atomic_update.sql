CREATE OR REPLACE FUNCTION public.admin_update_customisation_request(
  p_request_id uuid,
  p_status text,
  p_quoted_price_paise bigint,
  p_estimated_lead_days integer,
  p_admin_notes text
)
RETURNS void
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
BEGIN
  IF coalesce(auth.role(), '') <> 'authenticated'
     OR NOT private.is_store_admin() THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  IF p_request_id IS NULL
    OR p_status NOT IN ('new','reviewing','quoted','approved','declined','completed','cancelled')
    OR (p_quoted_price_paise IS NOT NULL AND p_quoted_price_paise < 0)
    OR (p_estimated_lead_days IS NOT NULL AND p_estimated_lead_days NOT BETWEEN 1 AND 180)
    OR length(coalesce(p_admin_notes,'')) > 2000
    OR (p_status = 'quoted' AND p_quoted_price_paise IS NULL)
  THEN
    RAISE EXCEPTION 'INVALID_CUSTOMISATION_UPDATE' USING ERRCODE = '22023';
  END IF;

  UPDATE public.customisation_requests
  SET status = p_status,
      quoted_price_paise = p_quoted_price_paise,
      estimated_lead_days = p_estimated_lead_days,
      admin_notes = nullif(p_admin_notes,''),
      updated_at = now()
  WHERE id = p_request_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'CUSTOMISATION_REQUEST_NOT_FOUND' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.admin_audit_log (
    actor_user_id, action, entity_type, entity_id, details
  ) VALUES (
    v_actor, 'customisation_request_updated', 'customisation_request',
    p_request_id::text,
    jsonb_build_object(
      'status', p_status,
      'quoted_price_paise', p_quoted_price_paise,
      'estimated_lead_days', p_estimated_lead_days
    )
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_update_customisation_request(uuid,text,bigint,integer,text)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_update_customisation_request(uuid,text,bigint,integer,text)
  TO authenticated;

NOTIFY pgrst, 'reload schema';
