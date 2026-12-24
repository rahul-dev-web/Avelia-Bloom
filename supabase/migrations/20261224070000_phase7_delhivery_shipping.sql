-- Phase 7: Delhivery configuration, shipment lifecycle and private labels.
CREATE TABLE public.shipping_settings (
  singleton_key boolean PRIMARY KEY DEFAULT true CHECK (singleton_key),
  environment text NOT NULL DEFAULT 'staging' CHECK (environment IN ('staging','production')),
  enabled boolean NOT NULL DEFAULT false,
  origin_pincode text NOT NULL DEFAULT '' CHECK (origin_pincode = '' OR origin_pincode ~ '^[1-9][0-9]{5}$'),
  origin_city text NOT NULL DEFAULT '',
  origin_state text NOT NULL DEFAULT '',
  pickup_location_name text NOT NULL DEFAULT '',
  seller_name text NOT NULL DEFAULT '',
  seller_address text NOT NULL DEFAULT '',
  seller_phone text NOT NULL DEFAULT '',
  package_weight_grams integer NOT NULL DEFAULT 0 CHECK (package_weight_grams >= 0 AND package_weight_grams <= 100000),
  package_length_cm numeric(8,2) NOT NULL DEFAULT 0 CHECK (package_length_cm >= 0),
  package_width_cm numeric(8,2) NOT NULL DEFAULT 0 CHECK (package_width_cm >= 0),
  package_height_cm numeric(8,2) NOT NULL DEFAULT 0 CHECK (package_height_cm >= 0),
  shipping_mode text NOT NULL DEFAULT 'Surface' CHECK (shipping_mode IN ('Surface','Express')),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT shipping_settings_enable_requires_pickup CHECK (
    NOT enabled OR (
      origin_pincode ~ '^[1-9][0-9]{5}$' AND length(btrim(origin_city)) >= 2
      AND length(btrim(origin_state)) >= 2 AND length(btrim(pickup_location_name)) >= 2
      AND length(btrim(seller_name)) >= 2 AND length(btrim(seller_address)) >= 8
      AND seller_phone ~ '^[6-9][0-9]{9}$' AND package_weight_grams > 0
      AND package_length_cm > 0 AND package_width_cm > 0 AND package_height_cm > 0
    )
  )
);
ALTER TABLE public.shipments
  ADD COLUMN IF NOT EXISTS creation_status text NOT NULL DEFAULT 'pending'
    CHECK (creation_status IN ('pending','creating','created','failed','unknown')),
  ADD COLUMN IF NOT EXISTS last_error text,
  ADD COLUMN IF NOT EXISTS last_synced_at timestamptz,
  ADD COLUMN IF NOT EXISTS estimated_shipping_paise bigint
    CHECK (estimated_shipping_paise IS NULL OR estimated_shipping_paise >= 0),
  ADD COLUMN IF NOT EXISTS cancellation_requested_at timestamptz;
ALTER TABLE public.shipment_events ADD COLUMN IF NOT EXISTS provider_event_key text;
CREATE UNIQUE INDEX IF NOT EXISTS shipments_one_outbound_per_order_idx
  ON public.shipments(order_id) WHERE shipment_type='outbound';
CREATE INDEX IF NOT EXISTS shipments_status_created_idx ON public.shipments(shipment_status,created_at DESC);
CREATE INDEX IF NOT EXISTS shipment_events_timeline_idx ON public.shipment_events(shipment_id,event_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS shipment_events_provider_dedupe_idx
  ON public.shipment_events(shipment_id,provider_event_key) WHERE provider_event_key IS NOT NULL;
ALTER TABLE public.shipping_settings ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.shipping_settings FROM PUBLIC,anon,authenticated;
GRANT SELECT,INSERT,UPDATE ON public.shipping_settings TO authenticated;
GRANT ALL ON public.shipping_settings TO service_role;
CREATE POLICY shipping_settings_admin_manage ON public.shipping_settings
  FOR ALL TO authenticated USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));
CREATE OR REPLACE FUNCTION public.get_order_status_by_token(p_tracking_token_hash text)
RETURNS jsonb LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $function$
  SELECT CASE WHEN o.id IS NULL THEN NULL ELSE jsonb_build_object(
    'order_number',o.order_number,'order_status',o.order_status,'payment_status',o.payment_status,
    'created_at',o.created_at,
    'shipments',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'carrier',s.carrier,'shipment_status',s.shipment_status,'awb',s.awb,
        'tracking_url',CASE WHEN s.awb IS NULL THEN NULL ELSE 'https://www.delhivery.com/track/package/'||s.awb END,
        'events',coalesce((
          SELECT jsonb_agg(jsonb_build_object('status',e.event_status,'description',e.event_description,'at',e.event_at) ORDER BY e.event_at DESC)
          FROM public.shipment_events e WHERE e.shipment_id=s.id
        ),'[]'::jsonb)
      ) ORDER BY s.created_at DESC)
      FROM public.shipments s WHERE s.order_id=o.id AND s.creation_status='created'
    ),'[]'::jsonb)
  ) END
  FROM public.orders o WHERE o.public_tracking_token_hash=p_tracking_token_hash
    AND o.public_tracking_token_revoked_at IS NULL AND o.public_tracking_token_expires_at>now()
    AND p_tracking_token_hash ~ '^[0-9a-f]{64}$';
$function$;
REVOKE ALL ON FUNCTION public.get_order_status_by_token(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_order_status_by_token(text) TO service_role;
INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES('shipment-labels','shipment-labels',false,5242880,ARRAY['application/pdf']::text[])
ON CONFLICT(id) DO UPDATE SET public=false,file_size_limit=EXCLUDED.file_size_limit,allowed_mime_types=EXCLUDED.allowed_mime_types;
DROP POLICY IF EXISTS shipment_labels_admin_read ON storage.objects;
CREATE POLICY shipment_labels_admin_read ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id='shipment-labels' AND (SELECT private.is_store_admin()));
NOTIFY pgrst,'reload schema';
