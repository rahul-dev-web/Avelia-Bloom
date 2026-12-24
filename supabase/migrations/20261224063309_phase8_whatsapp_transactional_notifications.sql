-- Phase 8: transactional WhatsApp consent, approved-template routing and reliable outbox.
CREATE TABLE public.whatsapp_contact_preferences (
  phone_e164 text PRIMARY KEY CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  opted_in boolean NOT NULL DEFAULT false, opted_in_at timestamptz, opted_out_at timestamptz,
  consent_source text NOT NULL DEFAULT 'checkout',
  last_order_id uuid REFERENCES public.orders(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.whatsapp_consents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  phone_e164 text NOT NULL CHECK (phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  consent_version text NOT NULL DEFAULT 'transactional-v1',
  consented_at timestamptz NOT NULL DEFAULT now(), revoked_at timestamptz,
  source text NOT NULL DEFAULT 'checkout', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.notification_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_template_id text NOT NULL UNIQUE, template_name text NOT NULL,
  language text NOT NULL, category text NOT NULL,
  provider_status text NOT NULL CHECK (provider_status IN ('APPROVED','PENDING','REJECTED','PAUSED','DISABLED','IN_APPEAL','UNKNOWN')),
  components jsonb NOT NULL DEFAULT '[]'::jsonb,
  event_type text CHECK (event_type IN ('order_received','payment_confirmed','shipped')),
  is_enabled boolean NOT NULL DEFAULT false,
  last_synced_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL
);
CREATE UNIQUE INDEX notification_templates_active_event_idx
  ON public.notification_templates(event_type) WHERE is_enabled=true AND event_type IS NOT NULL;
CREATE TABLE public.notification_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  dedupe_key text NOT NULL UNIQUE,
  event_type text NOT NULL CHECK (event_type IN ('order_received','payment_confirmed','shipped')),
  order_id uuid NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  shipment_id uuid REFERENCES public.shipments(id) ON DELETE SET NULL,
  template_id uuid REFERENCES public.notification_templates(id) ON DELETE SET NULL,
  recipient_e164 text NOT NULL CHECK (recipient_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  body_variables jsonb NOT NULL DEFAULT '[]'::jsonb CHECK (jsonb_typeof(body_variables)='array'),
  state text NOT NULL DEFAULT 'blocked' CHECK (state IN ('pending','processing','retrying','blocked','sent','delivered','read','failed','suppressed')),
  attempt_count integer NOT NULL DEFAULT 0 CHECK (attempt_count>=0),
  next_attempt_at timestamptz NOT NULL DEFAULT now(), processing_started_at timestamptz,
  provider_message_id text, last_error text,
  created_at timestamptz NOT NULL DEFAULT now(), updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_outbox_dispatch_idx ON public.notification_outbox(state,next_attempt_at,created_at);
CREATE INDEX notification_outbox_order_idx ON public.notification_outbox(order_id,created_at DESC);
CREATE INDEX notification_outbox_provider_message_idx ON public.notification_outbox(provider_message_id) WHERE provider_message_id IS NOT NULL;
CREATE TABLE public.notification_provider_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider_event_key text NOT NULL UNIQUE, provider_message_id text,
  event_status text NOT NULL CHECK (event_status IN ('sent','delivered','read','failed')),
  event_at timestamptz NOT NULL, error_code text, error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX notification_provider_events_message_idx ON public.notification_provider_events(provider_message_id,event_at DESC);

ALTER TABLE public.whatsapp_contact_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.whatsapp_consents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_outbox ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_provider_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.whatsapp_contact_preferences,public.whatsapp_consents,public.notification_templates,
  public.notification_outbox,public.notification_provider_events FROM PUBLIC,anon,authenticated;
GRANT SELECT ON public.whatsapp_contact_preferences,public.whatsapp_consents,public.notification_templates,
  public.notification_outbox,public.notification_provider_events TO authenticated;
GRANT ALL ON public.whatsapp_contact_preferences,public.whatsapp_consents,public.notification_templates,
  public.notification_outbox,public.notification_provider_events TO service_role;
CREATE POLICY whatsapp_preferences_admin_read ON public.whatsapp_contact_preferences FOR SELECT TO authenticated
  USING ((SELECT private.is_store_admin()));
CREATE POLICY whatsapp_consents_admin_read ON public.whatsapp_consents FOR SELECT TO authenticated
  USING ((SELECT private.is_store_admin()));
CREATE POLICY notification_templates_admin_read ON public.notification_templates FOR SELECT TO authenticated
  USING ((SELECT private.is_store_admin()));
CREATE POLICY notification_outbox_admin_read ON public.notification_outbox FOR SELECT TO authenticated
  USING ((SELECT private.is_store_admin()));
CREATE POLICY notification_provider_events_admin_read ON public.notification_provider_events FOR SELECT TO authenticated
  USING ((SELECT private.is_store_admin()));

CREATE OR REPLACE FUNCTION private.enqueue_whatsapp_notification(p_order_id uuid,p_event_type text,p_shipment_id uuid DEFAULT NULL)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE
  v_order public.orders%ROWTYPE; v_phone text; v_template public.notification_templates%ROWTYPE;
  v_awb text; v_variables jsonb; v_state text; v_error text; v_dedupe text;
BEGIN
  IF p_event_type NOT IN ('order_received','payment_confirmed','shipped') THEN RETURN; END IF;
  SELECT * INTO v_order FROM public.orders WHERE id=p_order_id;
  IF NOT FOUND THEN RETURN; END IF;
  SELECT pref.phone_e164 INTO v_phone
  FROM public.whatsapp_contact_preferences pref
  JOIN public.whatsapp_consents consent ON consent.phone_e164=pref.phone_e164
  WHERE consent.order_id=p_order_id AND consent.revoked_at IS NULL AND pref.opted_in=true
  ORDER BY consent.consented_at DESC LIMIT 1;
  IF v_phone IS NULL THEN RETURN; END IF;
  SELECT * INTO v_template FROM public.notification_templates
  WHERE event_type=p_event_type AND is_enabled=true ORDER BY last_synced_at DESC LIMIT 1;
  IF p_event_type='shipped' THEN
    SELECT awb INTO v_awb FROM public.shipments WHERE id=p_shipment_id AND order_id=p_order_id AND creation_status='created';
    IF v_awb IS NULL THEN RETURN; END IF;
    v_variables:=jsonb_build_array(v_order.order_number,v_awb,'https://www.delhivery.com/track/package/'||v_awb);
  ELSE
    v_variables:=jsonb_build_array(v_order.order_number,to_char(v_order.total_paise::numeric/100,'FM9999999990.00'));
  END IF;
  IF v_template.id IS NOT NULL AND v_template.provider_status='APPROVED' AND v_template.category='UTILITY' THEN
    v_state:='pending';v_error:=NULL;
  ELSE
    v_state:='blocked';v_error:='No enabled APPROVED UTILITY template is mapped for this event.';
  END IF;
  v_dedupe:=p_order_id::text||':'||p_event_type||':'||coalesce(p_shipment_id::text,'');
  INSERT INTO public.notification_outbox(dedupe_key,event_type,order_id,shipment_id,template_id,recipient_e164,body_variables,state,last_error)
  VALUES(v_dedupe,p_event_type,p_order_id,p_shipment_id,v_template.id,v_phone,v_variables,v_state,v_error)
  ON CONFLICT(dedupe_key) DO NOTHING;
END;
$function$;

CREATE OR REPLACE FUNCTION private.record_whatsapp_checkout_consent(p_order_id uuid,p_phone text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_phone text;
BEGIN
  IF p_phone !~ '^[6-9][0-9]{9}$' THEN RAISE EXCEPTION 'INVALID_WHATSAPP_PHONE'; END IF;
  v_phone:='+91'||p_phone;
  INSERT INTO public.whatsapp_contact_preferences(phone_e164,opted_in,opted_in_at,opted_out_at,consent_source,last_order_id,updated_at)
  VALUES(v_phone,true,now(),NULL,'checkout',p_order_id,now())
  ON CONFLICT(phone_e164) DO UPDATE SET opted_in=true,opted_in_at=now(),opted_out_at=NULL,
    consent_source='checkout',last_order_id=p_order_id,updated_at=now();
  INSERT INTO public.whatsapp_consents(order_id,phone_e164,consent_version,consented_at,revoked_at,source)
  VALUES(p_order_id,v_phone,'transactional-v1',now(),NULL,'checkout')
  ON CONFLICT(order_id) DO UPDATE SET phone_e164=EXCLUDED.phone_e164,consented_at=now(),revoked_at=NULL,source='checkout';
  PERFORM private.enqueue_whatsapp_notification(p_order_id,'order_received',NULL);
END;
$function$;

CREATE OR REPLACE FUNCTION private.enqueue_verified_payment_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
BEGIN
  IF NEW.order_status='paid' AND NEW.payment_status='verified'
     AND (OLD.order_status IS DISTINCT FROM NEW.order_status OR OLD.payment_status IS DISTINCT FROM NEW.payment_status) THEN
    PERFORM private.enqueue_whatsapp_notification(NEW.id,'payment_confirmed',NULL);
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS orders_enqueue_whatsapp_payment ON public.orders;
CREATE TRIGGER orders_enqueue_whatsapp_payment AFTER UPDATE OF order_status,payment_status
  ON public.orders FOR EACH ROW EXECUTE FUNCTION private.enqueue_verified_payment_notification();

CREATE OR REPLACE FUNCTION private.enqueue_shipment_notification()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_order_id uuid;
BEGIN
  IF NEW.event_status IN ('picked_up','in_transit','out_for_delivery') THEN
    SELECT order_id INTO v_order_id FROM public.shipments WHERE id=NEW.shipment_id AND creation_status='created';
    IF v_order_id IS NOT NULL THEN PERFORM private.enqueue_whatsapp_notification(v_order_id,'shipped',NEW.shipment_id); END IF;
  END IF;
  RETURN NEW;
END;
$function$;
DROP TRIGGER IF EXISTS shipment_events_enqueue_whatsapp ON public.shipment_events;
CREATE TRIGGER shipment_events_enqueue_whatsapp AFTER INSERT ON public.shipment_events
  FOR EACH ROW EXECUTE FUNCTION private.enqueue_shipment_notification();

CREATE OR REPLACE FUNCTION public.claim_notification_outbox(p_limit integer DEFAULT 10)
RETURNS SETOF public.notification_outbox LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  UPDATE public.notification_outbox outbox SET state='suppressed',last_error='Customer opted out or consent was revoked.',updated_at=now()
  WHERE outbox.state IN ('pending','retrying') AND NOT EXISTS (
    SELECT 1 FROM public.whatsapp_consents consent JOIN public.whatsapp_contact_preferences pref
      ON pref.phone_e164=consent.phone_e164
    WHERE consent.order_id=outbox.order_id AND consent.phone_e164=outbox.recipient_e164
      AND consent.revoked_at IS NULL AND pref.opted_in=true
  );
  UPDATE public.notification_outbox outbox SET state='blocked',last_error='Template is no longer approved or enabled.',updated_at=now()
  WHERE outbox.state IN ('pending','retrying') AND NOT EXISTS (
    SELECT 1 FROM public.notification_templates t WHERE t.id=outbox.template_id
      AND t.is_enabled=true AND t.provider_status='APPROVED' AND t.category='UTILITY'
  );
  RETURN QUERY
  WITH candidates AS (
    SELECT outbox.id FROM public.notification_outbox outbox
    WHERE (
      (outbox.state IN ('pending','retrying') AND outbox.next_attempt_at<=now())
      OR (outbox.state='processing' AND outbox.processing_started_at<now()-interval '10 minutes')
    )
    AND EXISTS (
      SELECT 1 FROM public.whatsapp_consents consent JOIN public.whatsapp_contact_preferences pref
        ON pref.phone_e164=consent.phone_e164
      WHERE consent.order_id=outbox.order_id AND consent.phone_e164=outbox.recipient_e164
        AND consent.revoked_at IS NULL AND pref.opted_in=true
    )
    AND EXISTS (
      SELECT 1 FROM public.notification_templates t WHERE t.id=outbox.template_id
        AND t.is_enabled=true AND t.provider_status='APPROVED' AND t.category='UTILITY'
    )
    ORDER BY outbox.created_at FOR UPDATE SKIP LOCKED LIMIT greatest(1,least(coalesce(p_limit,10),50))
  )
  UPDATE public.notification_outbox outbox SET state='processing',attempt_count=outbox.attempt_count+1,
    processing_started_at=now(),last_error=NULL,updated_at=now()
  FROM candidates WHERE outbox.id=candidates.id RETURNING outbox.*;
END;
$function$;

CREATE OR REPLACE FUNCTION public.complete_notification_outbox(p_outbox_id uuid,p_provider_message_id text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  UPDATE public.notification_outbox SET state='sent',provider_message_id=left(p_provider_message_id,200),
    processing_started_at=NULL,last_error=NULL,updated_at=now()
  WHERE id=p_outbox_id AND state='processing';
END;
$function$;

CREATE OR REPLACE FUNCTION public.fail_notification_outbox(p_outbox_id uuid,p_error text,p_retryable boolean DEFAULT true)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  UPDATE public.notification_outbox SET
    state=CASE WHEN p_retryable AND attempt_count<6 THEN 'retrying' ELSE 'failed' END,
    next_attempt_at=now()+make_interval(secs=>CASE
      WHEN attempt_count<=1 THEN 30 WHEN attempt_count=2 THEN 60 WHEN attempt_count=3 THEN 180
      WHEN attempt_count=4 THEN 600 WHEN attempt_count=5 THEN 1800 ELSE 3600 END),
    processing_started_at=NULL,last_error=left(coalesce(p_error,'WhatsApp request failed.'),500),updated_at=now()
  WHERE id=p_outbox_id AND state='processing';
END;
$function$;

CREATE OR REPLACE FUNCTION public.revoke_whatsapp_consent(p_phone_e164 text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path=''
AS $function$
DECLARE v_phone text;
BEGIN
  IF coalesce(auth.role(),'')<>'service_role' THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  v_phone:=CASE WHEN p_phone_e164 ~ '^[6-9][0-9]{9}$' THEN '+91'||p_phone_e164 ELSE p_phone_e164 END;
  IF v_phone !~ '^\+[1-9][0-9]{7,14}$' THEN RETURN false; END IF;
  UPDATE public.whatsapp_contact_preferences SET opted_in=false,opted_out_at=now(),updated_at=now() WHERE phone_e164=v_phone;
  UPDATE public.whatsapp_consents SET revoked_at=now() WHERE phone_e164=v_phone AND revoked_at IS NULL;
  UPDATE public.notification_outbox SET state='suppressed',last_error='Customer opted out via WhatsApp.',
    processing_started_at=NULL,updated_at=now()
  WHERE recipient_e164=v_phone AND state IN ('pending','retrying','processing','blocked');
  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.claim_notification_outbox(integer) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.complete_notification_outbox(uuid,text) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.fail_notification_outbox(uuid,text,boolean) FROM PUBLIC,anon,authenticated;
REVOKE ALL ON FUNCTION public.revoke_whatsapp_consent(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.claim_notification_outbox(integer) TO service_role;
GRANT EXECUTE ON FUNCTION public.complete_notification_outbox(uuid,text) TO service_role;
GRANT EXECUTE ON FUNCTION public.fail_notification_outbox(uuid,text,boolean) TO service_role;
GRANT EXECUTE ON FUNCTION public.revoke_whatsapp_consent(text) TO service_role;
DROP FUNCTION public.create_checkout_order(uuid,text,text,text,text,text,text,text,text,jsonb,text,text,jsonb);
CREATE OR REPLACE FUNCTION public.create_checkout_order(
  p_idempotency_key uuid,
  p_request_fingerprint text,
  p_tracking_token_hash text,
  p_order_number text,
  p_payment_reference text,
  p_rate_key_hash text,
  p_customer_name text,
  p_customer_phone text,
  p_customer_email text,
  p_shipping_address jsonb,
  p_shipping_pincode text,
  p_customer_note text,
  p_items jsonb,
  p_whatsapp_opt_in boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_request public.checkout_requests%ROWTYPE;
  v_item jsonb;
  v_snapshot jsonb;
  v_snapshots jsonb := '[]'::jsonb;
  v_variant record;
  v_rule public.shipping_serviceability_rules%ROWTYPE;
  v_upi public.upi_payment_profiles%ROWTYPE;
  v_attempts integer;
  v_qty integer;
  v_reserved integer;
  v_subtotal bigint := 0;
  v_shipping bigint := 0;
  v_total bigint := 0;
  v_order_id uuid;
  v_now timestamptz := now();
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
BEGIN
  IF p_idempotency_key IS NULL
    OR p_request_fingerprint !~ '^[0-9a-f]{64}$'
    OR p_tracking_token_hash !~ '^[0-9a-f]{64}$'
    OR p_rate_key_hash !~ '^[0-9a-f]{64}$'
    OR p_order_number !~ '^AVB-[A-Z0-9-]{6,48}$'
    OR p_payment_reference !~ '^AVB-[A-Z0-9-]{6,48}$'
    OR jsonb_typeof(p_items) <> 'array'
    OR jsonb_array_length(p_items) < 1 OR jsonb_array_length(p_items) > 20
    OR length(btrim(coalesce(p_customer_name,''))) NOT BETWEEN 2 AND 100
    OR p_customer_phone !~ '^[6-9][0-9]{9}$'
    OR p_shipping_pincode !~ '^[1-9][0-9]{5}$'
    OR jsonb_typeof(p_shipping_address) <> 'object'
  THEN RAISE EXCEPTION 'INVALID_CHECKOUT_INPUT' USING ERRCODE='22023'; END IF;

  INSERT INTO public.checkout_requests(idempotency_key,request_fingerprint,request_state)
  VALUES(p_idempotency_key,p_request_fingerprint,'processing')
  ON CONFLICT(idempotency_key) DO NOTHING;

  SELECT * INTO v_request FROM public.checkout_requests
  WHERE idempotency_key=p_idempotency_key FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'IDEMPOTENCY_CLAIM_FAILED' USING ERRCODE='P0001'; END IF;
  IF v_request.request_fingerprint <> p_request_fingerprint THEN
    RAISE EXCEPTION 'IDEMPOTENCY_PAYLOAD_MISMATCH' USING ERRCODE='P0001';
  END IF;

  IF v_request.request_state='completed' AND v_request.order_id IS NOT NULL THEN
    UPDATE public.orders SET public_tracking_token_hash=p_tracking_token_hash,
      public_tracking_token_issued_at=v_now,
      public_tracking_token_expires_at=v_now + interval '90 days',
      public_tracking_token_revoked_at=NULL,
      public_tracking_token_version=public_tracking_token_version+1
    WHERE id=v_request.order_id RETURNING * INTO v_order;
    SELECT * INTO v_payment FROM public.payments WHERE order_id=v_order.id ORDER BY created_at DESC LIMIT 1;
    SELECT * INTO v_upi FROM public.upi_payment_profiles WHERE singleton_key=true;
    IF p_whatsapp_opt_in THEN PERFORM private.record_whatsapp_checkout_consent(v_order.id,v_order.customer_phone); END IF;
    RETURN jsonb_build_object('ok',true,'replayed',true,'order_id',v_order.id,
      'order_number',v_order.order_number,'subtotal_paise',v_order.subtotal_paise,
      'shipping_paise',v_order.shipping_paise,'total_paise',v_order.total_paise,
      'payment_reference',v_payment.reference,'payment_status',v_payment.payment_status,
      'upi_payee_name',v_upi.payee_name,'upi_id',v_upi.upi_id,'qr_storage_path',v_upi.qr_storage_path);
  END IF;

  UPDATE public.inventory_reservations
  SET reservation_status='expired',updated_at=v_now
  WHERE reservation_status='reserved' AND expires_at <= v_now;

  INSERT INTO public.checkout_rate_limits(rate_key_hash,window_started_at,request_count)
  VALUES(p_rate_key_hash,v_now,1)
  ON CONFLICT(rate_key_hash) DO UPDATE SET
    window_started_at=CASE WHEN public.checkout_rate_limits.window_started_at <= v_now - interval '15 minutes' THEN v_now ELSE public.checkout_rate_limits.window_started_at END,
    request_count=CASE WHEN public.checkout_rate_limits.window_started_at <= v_now - interval '15 minutes' THEN 1 ELSE public.checkout_rate_limits.request_count+1 END,
    updated_at=v_now
  RETURNING request_count INTO v_attempts;
  IF v_attempts > 8 THEN RAISE EXCEPTION 'CHECKOUT_RATE_LIMITED' USING ERRCODE='P0001'; END IF;

  SELECT * INTO v_rule FROM public.shipping_serviceability_rules
  WHERE pincode=p_shipping_pincode AND is_active AND is_serviceable
    AND (effective_from IS NULL OR effective_from <= v_now)
    AND (effective_until IS NULL OR effective_until > v_now);
  IF NOT FOUND THEN RAISE EXCEPTION 'PIN_NOT_SERVICEABLE' USING ERRCODE='P0001'; END IF;

  SELECT * INTO v_upi FROM public.upi_payment_profiles
  WHERE singleton_key=true AND is_enabled=true AND verified_by IS NOT NULL AND verified_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'UPI_PROFILE_NOT_READY' USING ERRCODE='P0001'; END IF;

  FOR v_item IN
    SELECT value FROM jsonb_array_elements(p_items) AS items(value)
    ORDER BY value->>'variantId'
  LOOP
    IF coalesce(v_item->>'productId','') !~* '^[0-9a-f-]{36}$'
      OR coalesce(v_item->>'variantId','') !~* '^[0-9a-f-]{36}$'
      OR coalesce(v_item->>'quantity','') !~ '^[0-9]{1,2}$'
    THEN RAISE EXCEPTION 'INVALID_CHECKOUT_ITEM' USING ERRCODE='22023'; END IF;

    v_qty := (v_item->>'quantity')::integer;
    IF v_qty < 1 OR v_qty > 99 THEN RAISE EXCEPTION 'INVALID_CHECKOUT_QUANTITY' USING ERRCODE='22023'; END IF;
    IF EXISTS (
      SELECT 1 FROM jsonb_array_elements(v_snapshots) AS existing(value)
      WHERE existing.value->>'variant_id' = v_item->>'variantId'
    ) THEN RAISE EXCEPTION 'DUPLICATE_VARIANT_LINE' USING ERRCODE='22023'; END IF;

    SELECT v.id AS variant_id,v.product_id,v.sku,v.label AS variant_label,v.colour,v.design,
      v.price_paise,v.inventory_quantity,v.inventory_mode,p.name AS product_name,p.slug AS product_slug
    INTO v_variant
    FROM public.product_variants v
    JOIN public.store_products p ON p.id=v.product_id
    WHERE v.id=(v_item->>'variantId')::uuid
      AND v.product_id=(v_item->>'productId')::uuid
      AND v.is_active AND p.publication_status='active'
    FOR UPDATE OF v;
    IF NOT FOUND OR v_variant.price_paise IS NULL THEN
      RAISE EXCEPTION 'PRODUCT_OR_VARIANT_UNAVAILABLE' USING ERRCODE='P0001';
    END IF;

    IF v_variant.inventory_mode='tracked' THEN
      SELECT coalesce(sum(quantity),0)::integer INTO v_reserved
      FROM public.inventory_reservations
      WHERE variant_id=v_variant.variant_id AND reservation_status='reserved' AND expires_at>v_now;
      IF v_variant.inventory_quantity - v_reserved < v_qty THEN
        RAISE EXCEPTION 'INSUFFICIENT_STOCK' USING ERRCODE='P0001';
      END IF;
    END IF;

    v_subtotal := v_subtotal + (v_variant.price_paise * v_qty);
    v_snapshots := v_snapshots || jsonb_build_array(jsonb_build_object(
      'product_id',v_variant.product_id,'variant_id',v_variant.variant_id,
      'product_name',v_variant.product_name,'product_slug',v_variant.product_slug,
      'variant_label',v_variant.variant_label,'sku',v_variant.sku,
      'colour',v_variant.colour,'design',v_variant.design,
      'unit_price_paise',v_variant.price_paise,'quantity',v_qty,
      'line_total_paise',v_variant.price_paise*v_qty,'inventory_mode',v_variant.inventory_mode
    ));
  END LOOP;

  v_shipping := CASE
    WHEN v_rule.free_shipping_min_order_paise IS NOT NULL AND v_subtotal >= v_rule.free_shipping_min_order_paise THEN 0
    ELSE v_rule.shipping_fee_paise END;
  v_total := v_subtotal + v_shipping;
  IF v_total < 0 OR v_total > 9000000000000000 THEN RAISE EXCEPTION 'CHECKOUT_TOTAL_INVALID' USING ERRCODE='22003'; END IF;

  INSERT INTO public.orders(
    order_number,public_tracking_token_hash,public_tracking_token_issued_at,public_tracking_token_expires_at,
    customer_name,customer_phone,customer_email,shipping_address,shipping_pincode,
    order_status,payment_status,subtotal_paise,discount_paise,shipping_paise,total_paise,currency,customer_note
  ) VALUES(
    p_order_number,p_tracking_token_hash,v_now,v_now+interval '90 days',
    btrim(p_customer_name),p_customer_phone,nullif(btrim(coalesce(p_customer_email,'')),''),
    p_shipping_address,p_shipping_pincode,'pending_payment','pending',
    v_subtotal,0,v_shipping,v_total,'INR',nullif(left(coalesce(p_customer_note,''),500),'')
  ) RETURNING id INTO v_order_id;

  FOR v_snapshot IN SELECT value FROM jsonb_array_elements(v_snapshots) AS s(value)
  LOOP
    INSERT INTO public.order_items(
      order_id,product_id,variant_id,product_name_snapshot,product_slug_snapshot,
      variant_label_snapshot,sku_snapshot,colour_snapshot,design_snapshot,
      unit_price_paise,quantity,line_total_paise
    ) VALUES(
      v_order_id,(v_snapshot->>'product_id')::uuid,(v_snapshot->>'variant_id')::uuid,
      v_snapshot->>'product_name',v_snapshot->>'product_slug',v_snapshot->>'variant_label',
      v_snapshot->>'sku',v_snapshot->>'colour',v_snapshot->>'design',
      (v_snapshot->>'unit_price_paise')::bigint,(v_snapshot->>'quantity')::integer,
      (v_snapshot->>'line_total_paise')::bigint
    );
    IF v_snapshot->>'inventory_mode'='tracked' THEN
      INSERT INTO public.inventory_reservations(order_id,variant_id,quantity,reservation_status,expires_at)
      VALUES(v_order_id,(v_snapshot->>'variant_id')::uuid,(v_snapshot->>'quantity')::integer,'reserved',v_now+interval '30 minutes');
    END IF;
  END LOOP;

  INSERT INTO public.payments(order_id,method,payment_status,amount_paise,reference,reference_scope)
  VALUES(v_order_id,'upi_manual','pending',v_total,p_payment_reference,lower(btrim(v_upi.upi_id)));
  IF p_whatsapp_opt_in THEN PERFORM private.record_whatsapp_checkout_consent(v_order_id,p_customer_phone); END IF;

  UPDATE public.checkout_requests SET request_state='completed',order_id=v_order_id,updated_at=v_now
  WHERE idempotency_key=p_idempotency_key;

  RETURN jsonb_build_object('ok',true,'replayed',false,'order_id',v_order_id,
    'order_number',p_order_number,'subtotal_paise',v_subtotal,'shipping_paise',v_shipping,
    'total_paise',v_total,'payment_reference',p_payment_reference,'payment_status','pending',
    'upi_payee_name',v_upi.payee_name,'upi_id',v_upi.upi_id,'qr_storage_path',v_upi.qr_storage_path);
END;
$function$;
REVOKE ALL ON FUNCTION public.create_checkout_order(uuid,text,text,text,text,text,text,text,text,jsonb,text,text,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_checkout_order(uuid,text,text,text,text,text,text,text,text,jsonb,text,text,jsonb,boolean) TO service_role;
NOTIFY pgrst,'reload schema';
