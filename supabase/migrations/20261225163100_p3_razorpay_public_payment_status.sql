BEGIN;
CREATE OR REPLACE FUNCTION public.get_order_status_by_token(p_tracking_token_hash text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE WHEN o.id IS NULL THEN NULL ELSE jsonb_build_object(
    'order_number',o.order_number,'order_status',o.order_status,'payment_status',o.payment_status,
    'created_at',o.created_at,
    'total_paise',o.total_paise,'currency',o.currency,
    'gateway_review_required',coalesce((
      SELECT p.gateway_review_required FROM public.payments p
      WHERE p.order_id=o.id ORDER BY p.created_at DESC LIMIT 1
    ),false),
    'razorpay_payment_status',(
      SELECT p.razorpay_payment_status FROM public.payments p
      WHERE p.order_id=o.id ORDER BY p.created_at DESC LIMIT 1
    ),
    'shipments',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'carrier',s.carrier,
        'shipment_status',s.shipment_status,
        'awb',s.awb,
        'tracking_url',CASE WHEN s.awb IS NULL THEN NULL
          ELSE 'https://www.delhivery.com/track/package/' || s.awb END,
        'events',coalesce((
          SELECT jsonb_agg(jsonb_build_object(
            'status',e.event_status,'description',e.event_description,'at',e.event_at
          ) ORDER BY e.event_at DESC)
          FROM public.shipment_events e WHERE e.shipment_id=s.id
        ),'[]'::jsonb)
      ) ORDER BY s.created_at DESC)
      FROM public.shipments s WHERE s.order_id=o.id AND s.creation_status='created'
    ),'[]'::jsonb)
  ) END
  FROM public.orders o
  WHERE o.public_tracking_token_hash=p_tracking_token_hash
    AND o.public_tracking_token_revoked_at IS NULL
    AND o.public_tracking_token_expires_at > now()
    AND p_tracking_token_hash ~ '^[0-9a-f]{64}$';
$function$
;

REVOKE ALL ON FUNCTION public.get_order_status_by_token(text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_order_status_by_token(text)
  TO service_role;
COMMIT;
