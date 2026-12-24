-- Phase 5 server-only checkout and public-token operations.

ALTER TABLE public.orders
  ADD CONSTRAINT orders_total_math_check
  CHECK (discount_paise <= subtotal_paise AND total_paise = subtotal_paise - discount_paise + shipping_paise);

CREATE TABLE public.checkout_rate_limits (
  rate_key_hash text PRIMARY KEY CHECK (rate_key_hash ~ '^[0-9a-f]{64}$'),
  window_started_at timestamptz NOT NULL DEFAULT now(),
  request_count integer NOT NULL DEFAULT 0 CHECK (request_count >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE public.checkout_rate_limits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.checkout_rate_limits FROM anon,authenticated;
GRANT SELECT ON public.checkout_rate_limits TO authenticated;
CREATE POLICY checkout_rate_limits_admin_read ON public.checkout_rate_limits
  FOR SELECT TO authenticated USING ((SELECT private.is_store_admin()));

GRANT USAGE ON SCHEMA private TO service_role;
GRANT SELECT,INSERT,UPDATE ON
  public.checkout_requests,public.inventory_reservations,public.shipping_serviceability_rules,
  public.upi_payment_profiles,public.checkout_rate_limits,public.orders,public.order_items,
  public.payments,public.shipments,public.shipment_events,public.product_variants,
  public.inventory_movements,public.admin_audit_log
TO service_role;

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
  p_items jsonb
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

  UPDATE public.checkout_requests SET request_state='completed',order_id=v_order_id,updated_at=v_now
  WHERE idempotency_key=p_idempotency_key;

  RETURN jsonb_build_object('ok',true,'replayed',false,'order_id',v_order_id,
    'order_number',p_order_number,'subtotal_paise',v_subtotal,'shipping_paise',v_shipping,
    'total_paise',v_total,'payment_reference',p_payment_reference,'payment_status','pending',
    'upi_payee_name',v_upi.payee_name,'upi_id',v_upi.upi_id,'qr_storage_path',v_upi.qr_storage_path);
END;
$function$;
REVOKE ALL ON FUNCTION public.create_checkout_order(uuid,text,text,text,text,text,text,text,text,jsonb,text,text,jsonb) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_checkout_order(uuid,text,text,text,text,text,text,text,text,jsonb,text,text,jsonb) TO service_role;

CREATE OR REPLACE FUNCTION public.submit_payment_reference(p_tracking_token_hash text,p_customer_utr text)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE v_order public.orders%ROWTYPE; v_payment public.payments%ROWTYPE; v_scope text;
BEGIN
  IF p_tracking_token_hash !~ '^[0-9a-f]{64}$'
    OR upper(btrim(coalesce(p_customer_utr,''))) !~ '^[A-Z0-9-]{6,40}$'
  THEN RAISE EXCEPTION 'INVALID_PAYMENT_REFERENCE' USING ERRCODE='22023'; END IF;
  SELECT * INTO v_order FROM public.orders
  WHERE public_tracking_token_hash=p_tracking_token_hash
    AND public_tracking_token_revoked_at IS NULL
    AND public_tracking_token_expires_at > now()
  FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  SELECT * INTO v_payment FROM public.payments
  WHERE order_id=v_order.id ORDER BY created_at DESC LIMIT 1 FOR UPDATE;
  IF NOT FOUND OR v_payment.payment_status NOT IN ('pending','rejected') THEN
    RAISE EXCEPTION 'PAYMENT_NOT_ACCEPTING_REFERENCE' USING ERRCODE='P0001';
  END IF;
  SELECT lower(btrim(upi_id)) INTO v_scope FROM public.upi_payment_profiles WHERE singleton_key=true;
  UPDATE public.payments SET customer_utr=upper(btrim(p_customer_utr)),
    payment_status='submitted',updated_at=now()
  WHERE id=v_payment.id;
  UPDATE public.orders SET payment_status='submitted' WHERE id=v_order.id;
  RETURN jsonb_build_object('order_number',v_order.order_number,'payment_status','submitted');
END;
$function$;
REVOKE ALL ON FUNCTION public.submit_payment_reference(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.submit_payment_reference(text,text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_order_status_by_token(p_tracking_token_hash text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT CASE WHEN o.id IS NULL THEN NULL ELSE jsonb_build_object(
    'order_number',o.order_number,'order_status',o.order_status,'payment_status',o.payment_status,
    'created_at',o.created_at,
    'shipments',coalesce((
      SELECT jsonb_agg(jsonb_build_object(
        'carrier',s.carrier,'shipment_status',s.shipment_status,
        'events',coalesce((SELECT jsonb_agg(jsonb_build_object('status',e.event_status,'description',e.event_description,'at',e.event_at) ORDER BY e.event_at DESC)
          FROM public.shipment_events e WHERE e.shipment_id=s.id),'[]'::jsonb)
      ) ORDER BY s.created_at DESC) FROM public.shipments s WHERE s.order_id=o.id
    ),'[]'::jsonb)
  ) END
  FROM public.orders o
  WHERE o.public_tracking_token_hash=p_tracking_token_hash
    AND o.public_tracking_token_revoked_at IS NULL
    AND o.public_tracking_token_expires_at > now();
$function$;
REVOKE ALL ON FUNCTION public.get_order_status_by_token(text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_order_status_by_token(text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_review_payment(p_payment_id uuid,p_approved boolean,p_reason text DEFAULT '')
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid:=auth.uid();
  v_order_id uuid;
  v_status text;
  v_res record;
  v_before integer;
  v_after integer;
BEGIN
  IF v_actor IS NULL OR NOT (SELECT private.is_store_admin()) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
  SELECT order_id,payment_status INTO v_order_id,v_status FROM public.payments WHERE id=p_payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PAYMENT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
  IF v_status<>'submitted' THEN RAISE EXCEPTION 'PAYMENT_NOT_SUBMITTED' USING ERRCODE='22023'; END IF;

  IF p_approved THEN
    FOR v_res IN
      SELECT variant_id,quantity FROM public.inventory_reservations
      WHERE order_id=v_order_id AND reservation_status='reserved' AND expires_at>now()
      ORDER BY variant_id FOR UPDATE
    LOOP
      SELECT inventory_quantity INTO v_before FROM public.product_variants WHERE id=v_res.variant_id FOR UPDATE;
      IF v_before < v_res.quantity THEN RAISE EXCEPTION 'RESERVED_STOCK_NO_LONGER_AVAILABLE' USING ERRCODE='P0001'; END IF;
      v_after := v_before - v_res.quantity;
      UPDATE public.product_variants SET inventory_quantity=v_after WHERE id=v_res.variant_id;
      INSERT INTO public.inventory_movements(variant_id,quantity_delta,quantity_before,quantity_after,reason,actor_user_id)
      VALUES(v_res.variant_id,-v_res.quantity,v_before,v_after,'Order payment verified: '||v_order_id::text,v_actor);
      UPDATE public.inventory_reservations SET reservation_status='consumed',consumed_at=now(),updated_at=now()
      WHERE order_id=v_order_id AND variant_id=v_res.variant_id;
    END LOOP;
  ELSE
    UPDATE public.inventory_reservations SET reservation_status='released',released_at=now(),updated_at=now()
    WHERE order_id=v_order_id AND reservation_status='reserved';
  END IF;

  UPDATE public.payments SET payment_status=CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END,
    verified_by=CASE WHEN p_approved THEN v_actor ELSE NULL END,
    verified_at=CASE WHEN p_approved THEN now() ELSE NULL END
  WHERE id=p_payment_id;
  UPDATE public.orders SET payment_status=CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END,
    order_status=CASE WHEN p_approved THEN 'paid' ELSE 'pending_payment' END WHERE id=v_order_id;
  INSERT INTO public.admin_audit_log(actor_user_id,action,entity_type,entity_id,details)
  VALUES(v_actor,CASE WHEN p_approved THEN 'payment.verified' ELSE 'payment.rejected' END,
    'payment',p_payment_id::text,jsonb_build_object('order_id',v_order_id,'reason',left(coalesce(p_reason,''),240)));
  RETURN jsonb_build_object('payment_id',p_payment_id,'order_id',v_order_id,
    'payment_status',CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END);
END;
$function$;
REVOKE ALL ON FUNCTION public.admin_review_payment(uuid,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_review_payment(uuid,boolean,text) TO authenticated;

