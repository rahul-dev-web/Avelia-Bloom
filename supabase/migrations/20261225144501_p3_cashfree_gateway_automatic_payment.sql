BEGIN;

ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS cashfree_idempotency_key uuid NOT NULL DEFAULT gen_random_uuid(),
  ADD COLUMN IF NOT EXISTS cashfree_order_id text,
  ADD COLUMN IF NOT EXISTS cashfree_cf_order_id text,
  ADD COLUMN IF NOT EXISTS cashfree_payment_session_id text,
  ADD COLUMN IF NOT EXISTS cashfree_payment_id text,
  ADD COLUMN IF NOT EXISTS cashfree_order_status text,
  ADD COLUMN IF NOT EXISTS cashfree_payment_status text,
  ADD COLUMN IF NOT EXISTS cashfree_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS cashfree_last_checked_at timestamptz,
  ADD COLUMN IF NOT EXISTS gateway_review_required boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS gateway_review_reason text;

CREATE UNIQUE INDEX IF NOT EXISTS payments_cashfree_order_id_uidx
  ON public.payments(cashfree_order_id) WHERE cashfree_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS payments_cashfree_payment_id_uidx
  ON public.payments(cashfree_payment_id) WHERE cashfree_payment_id IS NOT NULL;

ALTER TABLE public.inventory_movements ALTER COLUMN actor_user_id DROP NOT NULL;

CREATE TABLE IF NOT EXISTS public.cashfree_gateway_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL UNIQUE CHECK (event_key ~ '^[0-9a-f]{64}$'),
  event_type text NOT NULL,
  cashfree_order_id text,
  cashfree_payment_id text,
  payment_status text,
  amount_paise bigint,
  currency text,
  payload_sha256 text CHECK (payload_sha256 IS NULL OR payload_sha256 ~ '^[0-9a-f]{64}$'),
  processing_result text NOT NULL DEFAULT 'received'
    CHECK (processing_result IN ('received','ignored','verified','duplicate_success','amount_mismatch','stock_unavailable','unknown_order')),
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS cashfree_gateway_events_order_idx
  ON public.cashfree_gateway_events(cashfree_order_id,received_at DESC);
CREATE INDEX IF NOT EXISTS cashfree_gateway_events_payment_idx
  ON public.cashfree_gateway_events(cashfree_payment_id) WHERE cashfree_payment_id IS NOT NULL;
ALTER TABLE public.cashfree_gateway_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.cashfree_gateway_events FROM PUBLIC,anon,authenticated;
GRANT ALL ON TABLE public.cashfree_gateway_events TO service_role;

CREATE OR REPLACE FUNCTION public.create_checkout_order_gst(p_idempotency_key uuid, p_request_fingerprint text, p_tracking_token_hash text, p_order_number text, p_payment_reference text, p_rate_key_hash text, p_customer_name text, p_customer_phone text, p_customer_email text, p_shipping_address jsonb, p_billing_address jsonb, p_shipping_pincode text, p_place_of_supply_state_code text, p_buyer_gstin text, p_customer_note text, p_items jsonb, p_whatsapp_opt_in boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_request public.checkout_requests%ROWTYPE;
  v_item jsonb;
  v_snapshot jsonb;
  v_snapshots jsonb := '[]'::jsonb;
  v_variant record;
  v_rule public.shipping_serviceability_rules%ROWTYPE;
  v_settings public.invoice_settings%ROWTYPE;
  v_attempts integer;
  v_qty integer;
  v_reserved integer;
  v_subtotal bigint := 0;
  v_shipping bigint := 0;
  v_shipping_taxable bigint := 0;
  v_shipping_cgst bigint := 0;
  v_shipping_sgst bigint := 0;
  v_shipping_igst bigint := 0;
  v_shipping_cess bigint := 0;
  v_taxable_total bigint := 0;
  v_cgst bigint := 0;
  v_sgst bigint := 0;
  v_igst bigint := 0;
  v_cess bigint := 0;
  v_tax_total bigint := 0;
  v_total bigint := 0;
  v_order_id uuid;
  v_now timestamptz := now();
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_document_type text := 'payment_receipt';
  v_gst_mode boolean := false;
  v_interstate boolean := false;
  v_line_gross bigint;
  v_line_taxable bigint;
  v_line_gst bigint;
  v_line_cess bigint;
  v_line_cgst bigint;
  v_line_sgst bigint;
  v_line_igst bigint;
  v_line_tax_mode text;
  v_ship_gst bigint := 0;
  v_ship_rate numeric(5,2);
  v_ship_cess_rate numeric(5,2);
  v_ship_cess bigint := 0;
  v_ship_base bigint;
  v_ship_tax bigint;
  v_combined_rate numeric;
  v_buyer_gstin text := nullif(upper(btrim(coalesce(p_buyer_gstin,''))), '');
  v_billing_address jsonb := coalesce(nullif(p_billing_address, '{}'::jsonb), p_shipping_address);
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

  IF v_buyer_gstin IS NOT NULL AND v_buyer_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' THEN
    RAISE EXCEPTION 'INVALID_BUYER_GSTIN' USING ERRCODE='22023';
  END IF;

  SELECT * INTO v_settings FROM public.invoice_settings WHERE singleton_key = true;
  v_document_type := coalesce(v_settings.document_type, 'payment_receipt');
  v_gst_mode := v_document_type IN ('tax_invoice','bill_of_supply');

  IF v_gst_mode THEN
    IF v_settings.seller_gstin IS NULL OR v_settings.seller_state_code IS NULL
      OR left(v_settings.seller_gstin,2) <> v_settings.seller_state_code
      OR coalesce(p_place_of_supply_state_code,'') !~ '^(0[1-9]|[12][0-9]|3[0-8]|97)$' THEN
      RAISE EXCEPTION 'GST_SELLER_OR_PLACE_OF_SUPPLY_INCOMPLETE' USING ERRCODE='22023';
    END IF;
    IF v_document_type = 'tax_invoice' AND v_settings.gst_registration_type <> 'regular' THEN
      RAISE EXCEPTION 'GST_REGULAR_SCHEME_REQUIRED' USING ERRCODE='22023';
    END IF;
    IF v_document_type = 'bill_of_supply' AND v_settings.gst_registration_type <> 'composition' THEN
      RAISE EXCEPTION 'GST_COMPOSITION_SCHEME_REQUIRED' USING ERRCODE='22023';
    END IF;
  END IF;
  v_interstate := v_gst_mode AND v_settings.seller_state_code <> p_place_of_supply_state_code;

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
    IF p_whatsapp_opt_in THEN
      PERFORM private.record_whatsapp_checkout_consent(v_order.id, v_order.customer_phone);
    END IF;
    RETURN jsonb_build_object('ok',true,'replayed',true,'order_id',v_order.id,
      'order_number',v_order.order_number,'subtotal_paise',v_order.subtotal_paise,
      'shipping_paise',v_order.shipping_paise,
      'shipping_total_paise',v_order.shipping_paise + v_order.shipping_cgst_paise + v_order.shipping_sgst_paise + v_order.shipping_igst_paise + v_order.shipping_cess_paise,
      'taxable_value_paise',v_order.taxable_value_paise,
      'cgst_paise',v_order.cgst_paise,'sgst_paise',v_order.sgst_paise,'igst_paise',v_order.igst_paise,
      'cess_paise',v_order.cess_paise,'tax_total_paise',v_order.tax_total_paise,
      'total_paise',v_order.total_paise,'currency',v_order.currency,
      'document_type',v_document_type,
      'payment_reference',v_payment.reference,'payment_status',v_payment.payment_status,
      'upi_payee_name',NULL,'upi_id',NULL,'qr_storage_path',NULL);
  END IF;

  UPDATE public.inventory_reservations SET reservation_status='expired',updated_at=v_now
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

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) AS items(value) ORDER BY value->>'variantId'
  LOOP
    IF coalesce(v_item->>'productId','') !~* '^[0-9a-f-]{36}$'
      OR coalesce(v_item->>'variantId','') !~* '^[0-9a-f-]{36}$'
      OR coalesce(v_item->>'quantity','') !~ '^[0-9]{1,2}$'
    THEN RAISE EXCEPTION 'INVALID_CHECKOUT_ITEM' USING ERRCODE='22023'; END IF;

    v_qty := (v_item->>'quantity')::integer;
    IF v_qty < 1 OR v_qty > 99 THEN RAISE EXCEPTION 'INVALID_CHECKOUT_QUANTITY' USING ERRCODE='22023'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_snapshots) AS existing(value)
      WHERE existing.value->>'variant_id' = v_item->>'variantId') THEN
      RAISE EXCEPTION 'DUPLICATE_VARIANT_LINE' USING ERRCODE='22023';
    END IF;

    SELECT v.id AS variant_id,v.product_id,v.sku,v.label AS variant_label,v.colour,v.design,
      v.price_paise,v.inventory_quantity,v.inventory_mode,p.name AS product_name,p.slug AS product_slug,
      v.hsn_code,v.gst_rate,v.cess_rate,v.price_tax_mode,v.uqc_code
    INTO v_variant
    FROM public.product_variants v
    JOIN public.store_products p ON p.id=v.product_id
    WHERE v.id=(v_item->>'variantId')::uuid AND v.product_id=(v_item->>'productId')::uuid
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

    v_line_gross := v_variant.price_paise * v_qty;
    v_line_taxable := v_line_gross;
    v_line_gst := 0; v_line_cess := 0; v_line_cgst := 0; v_line_sgst := 0; v_line_igst := 0;
    v_line_tax_mode := 'inclusive';

    IF v_document_type = 'tax_invoice' THEN
      IF v_variant.hsn_code IS NULL OR v_variant.gst_rate IS NULL THEN
        RAISE EXCEPTION 'GST_PRODUCT_CLASSIFICATION_REQUIRED' USING ERRCODE='P0001';
      END IF;
      v_line_tax_mode := v_variant.price_tax_mode;
      v_combined_rate := v_variant.gst_rate + v_variant.cess_rate;
      IF v_line_tax_mode = 'inclusive' AND v_combined_rate > 0 THEN
        v_line_taxable := round(v_line_gross * 100 / (100 + v_combined_rate),0)::bigint;
        v_line_cess := round(v_line_taxable * v_variant.cess_rate / 100,0)::bigint;
        v_line_gst := v_line_gross - v_line_taxable - v_line_cess;
      ELSE
        v_line_taxable := v_line_gross;
        v_line_gst := round(v_line_taxable * v_variant.gst_rate / 100,0)::bigint;
        v_line_cess := round(v_line_taxable * v_variant.cess_rate / 100,0)::bigint;
      END IF;
      IF v_interstate THEN
        v_line_igst := v_line_gst;
      ELSE
        v_line_cgst := floor(v_line_gst::numeric / 2)::bigint;
        v_line_sgst := v_line_gst - v_line_cgst;
      END IF;
      v_cgst := v_cgst + v_line_cgst; v_sgst := v_sgst + v_line_sgst;
      v_igst := v_igst + v_line_igst; v_cess := v_cess + v_line_cess;
    ELSIF v_document_type = 'bill_of_supply' THEN
      IF v_variant.hsn_code IS NULL THEN
        RAISE EXCEPTION 'GST_PRODUCT_HSN_REQUIRED' USING ERRCODE='P0001';
      END IF;
    END IF;

    v_subtotal := v_subtotal + v_line_taxable;
    IF v_gst_mode THEN v_taxable_total := v_taxable_total + v_line_taxable; END IF;
    v_snapshots := v_snapshots || jsonb_build_array(jsonb_build_object(
      'product_id',v_variant.product_id,'variant_id',v_variant.variant_id,
      'product_name',v_variant.product_name,'product_slug',v_variant.product_slug,
      'variant_label',v_variant.variant_label,'sku',v_variant.sku,
      'colour',v_variant.colour,'design',v_variant.design,
      'unit_price_paise',v_variant.price_paise,'quantity',v_qty,
      'line_total_paise',v_line_taxable,'gross_line_paise',v_line_gross,
      'taxable_value_paise',v_line_taxable,'cgst_paise',v_line_cgst,'sgst_paise',v_line_sgst,
      'igst_paise',v_line_igst,'cess_paise',v_line_cess,
      'hsn_code',v_variant.hsn_code,'gst_rate',v_variant.gst_rate,
      'cess_rate',v_variant.cess_rate,'price_tax_mode',v_line_tax_mode,
      'uqc_code',v_variant.uqc_code,'inventory_mode',v_variant.inventory_mode
    ));
  END LOOP;

  v_shipping := CASE
    WHEN v_rule.free_shipping_min_order_paise IS NOT NULL AND v_subtotal >= v_rule.free_shipping_min_order_paise THEN 0
    ELSE v_rule.shipping_fee_paise END;

  IF v_document_type = 'tax_invoice' AND v_shipping > 0 THEN
    IF v_settings.shipping_tax_treatment = 'pending_review' THEN
      RAISE EXCEPTION 'GST_SHIPPING_TREATMENT_REQUIRED' USING ERRCODE='P0001';
    ELSIF v_settings.shipping_tax_treatment = 'taxable' THEN
      IF v_settings.shipping_hsn_code IS NULL OR v_settings.shipping_gst_rate IS NULL THEN
        RAISE EXCEPTION 'GST_SHIPPING_CLASSIFICATION_REQUIRED' USING ERRCODE='P0001';
      END IF;
      v_ship_rate := v_settings.shipping_gst_rate;
      v_ship_cess_rate := v_settings.shipping_cess_rate;
      v_combined_rate := v_ship_rate + v_ship_cess_rate;
      IF v_settings.shipping_price_tax_mode = 'inclusive' AND v_combined_rate > 0 THEN
        v_ship_base := round(v_shipping * 100 / (100 + v_combined_rate),0)::bigint;
        v_ship_cess := round(v_ship_base * v_ship_cess_rate / 100,0)::bigint;
        v_ship_tax := v_shipping - v_ship_base;
        v_ship_gst := v_ship_tax - v_ship_cess;
      ELSE
        v_ship_base := v_shipping;
        v_ship_gst := round(v_ship_base * v_ship_rate / 100,0)::bigint;
        v_ship_cess := round(v_ship_base * v_ship_cess_rate / 100,0)::bigint;
      END IF;
      v_shipping := v_ship_base;
      v_shipping_taxable := v_ship_base;
      IF v_interstate THEN
        v_shipping_igst := v_ship_gst;
      ELSE
        v_shipping_cgst := floor(v_ship_gst::numeric / 2)::bigint;
        v_shipping_sgst := v_ship_gst - v_shipping_cgst;
      END IF;
      v_cess := v_cess + v_ship_cess;
      v_cgst := v_cgst + v_shipping_cgst; v_sgst := v_sgst + v_shipping_sgst;
      v_igst := v_igst + v_shipping_igst;
    END IF;
  END IF;

  v_tax_total := v_cgst + v_sgst + v_igst + v_cess;
  v_total := v_subtotal + v_shipping + v_tax_total;
  IF v_total < 0 OR v_total > 9000000000000000 THEN RAISE EXCEPTION 'CHECKOUT_TOTAL_INVALID' USING ERRCODE='22003'; END IF;

  INSERT INTO public.orders(
    order_number,public_tracking_token_hash,public_tracking_token_issued_at,public_tracking_token_expires_at,
    customer_name,customer_phone,customer_email,shipping_address,billing_address,shipping_pincode,
    buyer_gstin,place_of_supply_state_code,order_status,payment_status,
    subtotal_paise,discount_paise,shipping_paise,total_paise,currency,customer_note,
    taxable_value_paise,cgst_paise,sgst_paise,igst_paise,cess_paise,tax_total_paise,
    shipping_taxable_value_paise,shipping_cgst_paise,shipping_sgst_paise,shipping_igst_paise,shipping_cess_paise,
    tax_snapshot,tax_engine_version
  ) VALUES(
    p_order_number,p_tracking_token_hash,v_now,v_now+interval '90 days',
    btrim(p_customer_name),p_customer_phone,nullif(btrim(coalesce(p_customer_email,'')),''),
    p_shipping_address,v_billing_address,p_shipping_pincode,v_buyer_gstin,
    CASE WHEN v_gst_mode THEN p_place_of_supply_state_code ELSE NULL END,
    'pending_payment','pending',v_subtotal,0,v_shipping,v_total,'INR',nullif(left(coalesce(p_customer_note,''),500),''),
    v_taxable_total,v_cgst,v_sgst,v_igst,v_cess,v_tax_total,
    v_shipping_taxable,v_shipping_cgst,v_shipping_sgst,v_shipping_igst,v_shipping_cess,
    jsonb_build_object('engine','gst-v1','document_type',v_document_type,'seller_state_code',v_settings.seller_state_code,
      'place_of_supply_state_code',p_place_of_supply_state_code,'interstate',v_interstate,
      'shipping_tax_treatment',v_settings.shipping_tax_treatment,'shipping_price_tax_mode',v_settings.shipping_price_tax_mode),
    'gst-v1'
  ) RETURNING id INTO v_order_id;

  FOR v_snapshot IN SELECT value FROM jsonb_array_elements(v_snapshots) AS s(value)
  LOOP
    INSERT INTO public.order_items(
      order_id,product_id,variant_id,product_name_snapshot,product_slug_snapshot,
      variant_label_snapshot,sku_snapshot,colour_snapshot,design_snapshot,
      unit_price_paise,quantity,line_total_paise,hsn_code_snapshot,gst_rate_snapshot,cess_rate_snapshot,
      price_tax_mode_snapshot,uqc_code_snapshot,taxable_value_paise,cgst_paise,sgst_paise,igst_paise,cess_paise
    ) VALUES(
      v_order_id,(v_snapshot->>'product_id')::uuid,(v_snapshot->>'variant_id')::uuid,
      v_snapshot->>'product_name',v_snapshot->>'product_slug',v_snapshot->>'variant_label',
      v_snapshot->>'sku',v_snapshot->>'colour',v_snapshot->>'design',
      (v_snapshot->>'unit_price_paise')::bigint,(v_snapshot->>'quantity')::integer,(v_snapshot->>'line_total_paise')::bigint,
      nullif(v_snapshot->>'hsn_code',''),nullif(v_snapshot->>'gst_rate','')::numeric,
      coalesce((v_snapshot->>'cess_rate')::numeric,0),coalesce(v_snapshot->>'price_tax_mode','inclusive'),
      coalesce(v_snapshot->>'uqc_code','NOS'),(v_snapshot->>'taxable_value_paise')::bigint,
      (v_snapshot->>'cgst_paise')::bigint,(v_snapshot->>'sgst_paise')::bigint,
      (v_snapshot->>'igst_paise')::bigint,(v_snapshot->>'cess_paise')::bigint
    );
    IF v_snapshot->>'inventory_mode'='tracked' THEN
      INSERT INTO public.inventory_reservations(order_id,variant_id,quantity,reservation_status,expires_at)
      VALUES(v_order_id,(v_snapshot->>'variant_id')::uuid,(v_snapshot->>'quantity')::integer,'reserved',v_now+interval '30 minutes');
    END IF;
  END LOOP;

  INSERT INTO public.payments(order_id,method,payment_status,amount_paise,reference,reference_scope)
  VALUES(v_order_id,'payment_gateway','pending',v_total,NULL,NULL);

  IF p_whatsapp_opt_in THEN PERFORM private.record_whatsapp_checkout_consent(v_order_id,p_customer_phone); END IF;
  UPDATE public.checkout_requests SET request_state='completed',order_id=v_order_id,updated_at=v_now
  WHERE idempotency_key=p_idempotency_key;

  RETURN jsonb_build_object('ok',true,'replayed',false,'order_id',v_order_id,
    'order_number',p_order_number,'subtotal_paise',v_subtotal,'shipping_paise',v_shipping,
    'shipping_total_paise',v_shipping+v_shipping_cgst+v_shipping_sgst+v_shipping_igst+v_shipping_cess,
    'taxable_value_paise',v_taxable_total,'cgst_paise',v_cgst,'sgst_paise',v_sgst,
    'igst_paise',v_igst,'cess_paise',v_cess,'tax_total_paise',v_tax_total,
    'total_paise',v_total,'currency','INR','document_type',v_document_type,
    'payment_reference',NULL,'payment_status','pending',
    'upi_payee_name',NULL,'upi_id',NULL,'qr_storage_path',NULL);
END;
$function$


REVOKE ALL ON FUNCTION public.create_checkout_order_gst(uuid,text,text,text,text,text,text,text,text,jsonb,jsonb,text,text,text,text,jsonb,boolean)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_checkout_order_gst(uuid,text,text,text,text,text,text,text,text,jsonb,jsonb,text,text,text,text,jsonb,boolean)
  TO service_role;

CREATE OR REPLACE FUNCTION public.confirm_cashfree_payment(p_cashfree_order_id text, p_cf_payment_id text, p_amount_paise bigint, p_currency text, p_gateway_status text, p_event_key text, p_event_type text, p_payload_sha256 text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_event_id uuid;
  v_payment public.payments%ROWTYPE;
  v_order public.orders%ROWTYPE;
  v_item record;
  v_variant public.product_variants%ROWTYPE;
  v_existing public.inventory_reservations%ROWTYPE;
  v_has_reservation boolean;
  v_required integer;
  v_own_reserved integer;
  v_all_reserved integer;
  v_available integer;
  v_before integer;
  v_after integer;
  v_problem text;
  v_now timestamptz := clock_timestamp();
BEGIN
  IF coalesce(p_cashfree_order_id,'') !~ '^AVB-[A-Z0-9-]{6,48}$'
    OR coalesce(p_cf_payment_id,'') !~ '^[A-Za-z0-9_-]{1,100}$'
    OR coalesce(p_currency,'') !~ '^[A-Z]{3}$'
    OR coalesce(p_gateway_status,'') NOT IN ('SUCCESS','FAILED','PENDING','USER_DROPPED','CANCELLED')
    OR coalesce(p_event_key,'') !~ '^[0-9a-f]{64}$'
    OR coalesce(p_event_type,'') = ''
    OR length(p_event_type) > 120
    OR p_amount_paise IS NULL OR p_amount_paise < 0
    OR (p_payload_sha256 IS NOT NULL AND p_payload_sha256 !~ '^[0-9a-f]{64}$')
  THEN
    RAISE EXCEPTION 'INVALID_CASHFREE_EVENT' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.cashfree_gateway_events(
    event_key,event_type,cashfree_order_id,cashfree_payment_id,payment_status,
    amount_paise,currency,payload_sha256,processing_result
  ) VALUES (
    p_event_key,left(p_event_type,120),p_cashfree_order_id,p_cf_payment_id,
    p_gateway_status,p_amount_paise,p_currency,p_payload_sha256,'received'
  )
  ON CONFLICT(event_key) DO NOTHING
  RETURNING id INTO v_event_id;

  IF v_event_id IS NULL THEN
    RETURN jsonb_build_object('ok',true,'result','duplicate_event');
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE cashfree_order_id=p_cashfree_order_id AND method='payment_gateway'
  FOR UPDATE;
  IF NOT FOUND THEN
    UPDATE public.cashfree_gateway_events
    SET processing_result='unknown_order',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',false,'result','unknown_order');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id=v_payment.order_id FOR UPDATE;
  IF NOT FOUND THEN
    UPDATE public.cashfree_gateway_events
    SET processing_result='unknown_order',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',false,'result','unknown_order');
  END IF;

  IF p_gateway_status <> 'SUCCESS' THEN
    UPDATE public.payments
    SET cashfree_payment_status=p_gateway_status,cashfree_last_checked_at=v_now,updated_at=v_now
    WHERE id=v_payment.id;
    UPDATE public.cashfree_gateway_events
    SET processing_result='ignored',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',true,'result','not_success');
  END IF;

  IF p_amount_paise <> v_payment.amount_paise
    OR p_amount_paise <> v_order.total_paise
    OR p_currency <> v_order.currency
  THEN
    UPDATE public.payments
    SET gateway_review_required=true,
        gateway_review_reason='Cashfree success amount or currency does not match the stored order total.',
        cashfree_payment_status=p_gateway_status,
        cashfree_last_checked_at=v_now,
        updated_at=v_now
    WHERE id=v_payment.id;
    UPDATE public.cashfree_gateway_events
    SET processing_result='amount_mismatch',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',false,'result','amount_mismatch');
  END IF;

  -- A return-page status check can beat the asynchronous webhook. The same
  -- successful provider payment ID is an idempotent confirmation, not a second charge.
  IF v_payment.payment_status='verified'
    AND v_order.payment_status='verified'
    AND v_payment.cashfree_payment_id=p_cf_payment_id
  THEN
    UPDATE public.cashfree_gateway_events
    SET processing_result='duplicate_success',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',true,'result','duplicate_same_payment');
  END IF;

  IF v_order.payment_status='verified' OR v_order.order_status <> 'pending_payment'
    OR v_payment.payment_status <> 'pending'
  THEN
    UPDATE public.payments
    SET gateway_review_required=true,
        gateway_review_reason='A second Cashfree success with a different payment ID was received after the order had already left the pending-payment state.',
        cashfree_payment_status=p_gateway_status,
        cashfree_last_checked_at=v_now,
        updated_at=v_now
    WHERE id=v_payment.id;
    UPDATE public.cashfree_gateway_events
    SET processing_result='duplicate_success',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',true,'result','duplicate_success');
  END IF;

  -- First pass locks and validates every affected variant before any stock mutation.
  FOR v_item IN
    SELECT oi.variant_id,sum(oi.quantity)::integer AS required_quantity
    FROM public.order_items oi
    WHERE oi.order_id=v_order.id
    GROUP BY oi.variant_id
    ORDER BY oi.variant_id
  LOOP
    IF v_item.variant_id IS NULL THEN
      v_problem := 'An order item is missing its inventory variant.';
      EXIT;
    END IF;

    SELECT * INTO v_variant FROM public.product_variants
    WHERE id=v_item.variant_id FOR UPDATE;
    IF NOT FOUND THEN
      v_problem := 'An order inventory variant no longer exists.';
      EXIT;
    END IF;

    SELECT * INTO v_existing FROM public.inventory_reservations
    WHERE order_id=v_order.id AND variant_id=v_item.variant_id FOR UPDATE;
    v_has_reservation := FOUND;

    IF v_variant.inventory_mode='tracked' OR v_has_reservation THEN
      v_required := v_item.required_quantity;
      IF v_has_reservation AND v_existing.quantity <> v_required THEN
        v_problem := 'The inventory reservation quantity does not match the order.';
        EXIT;
      END IF;

      SELECT coalesce(sum(quantity),0)::integer INTO v_all_reserved
      FROM public.inventory_reservations
      WHERE variant_id=v_item.variant_id
        AND reservation_status='reserved' AND expires_at>v_now;

      SELECT coalesce(sum(quantity),0)::integer INTO v_own_reserved
      FROM public.inventory_reservations
      WHERE order_id=v_order.id AND variant_id=v_item.variant_id
        AND reservation_status='reserved' AND expires_at>v_now;

      v_available := v_variant.inventory_quantity-v_all_reserved+v_own_reserved;
      IF v_available < v_required THEN
        v_problem := 'Cashfree received the payment, but available stock is insufficient. Refund or owner-approved stock reconciliation is required.';
        EXIT;
      END IF;
    END IF;
  END LOOP;

  IF v_problem IS NOT NULL THEN
    UPDATE public.payments
    SET gateway_review_required=true,gateway_review_reason=left(v_problem,500),
        cashfree_payment_status=p_gateway_status,cashfree_payment_id=p_cf_payment_id,
        cashfree_last_checked_at=v_now,updated_at=v_now
    WHERE id=v_payment.id;
    UPDATE public.cashfree_gateway_events
    SET processing_result='stock_unavailable',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',false,'result','stock_unavailable','review_required',true);
  END IF;

  -- Second pass performs the inventory and order/payment transitions atomically.
  FOR v_item IN
    SELECT oi.variant_id,sum(oi.quantity)::integer AS required_quantity
    FROM public.order_items oi
    WHERE oi.order_id=v_order.id
    GROUP BY oi.variant_id
    ORDER BY oi.variant_id
  LOOP
    SELECT * INTO v_variant FROM public.product_variants
    WHERE id=v_item.variant_id FOR UPDATE;

    SELECT * INTO v_existing FROM public.inventory_reservations
    WHERE order_id=v_order.id AND variant_id=v_item.variant_id FOR UPDATE;
    v_has_reservation := FOUND;

    IF v_variant.inventory_mode='tracked' OR v_has_reservation THEN
      v_required := v_item.required_quantity;
      v_before := v_variant.inventory_quantity;
      v_after := v_before-v_required;

      UPDATE public.product_variants
      SET inventory_quantity=v_after,updated_at=v_now
      WHERE id=v_item.variant_id;

      INSERT INTO public.inventory_movements(
        variant_id,quantity_delta,quantity_before,quantity_after,reason,actor_user_id
      ) VALUES (
        v_item.variant_id,-v_required,v_before,v_after,
        'Cashfree payment verified for order '||v_order.order_number,NULL
      );

      IF v_has_reservation THEN
        UPDATE public.inventory_reservations
        SET reservation_status='consumed',consumed_at=v_now,released_at=NULL,updated_at=v_now
        WHERE order_id=v_order.id AND variant_id=v_item.variant_id;
      ELSE
        INSERT INTO public.inventory_reservations(
          order_id,variant_id,quantity,reservation_status,expires_at,consumed_at,updated_at
        ) VALUES (
          v_order.id,v_item.variant_id,v_required,'consumed',v_now,v_now,v_now
        );
      END IF;
    END IF;
  END LOOP;

  UPDATE public.payments
  SET payment_status='verified',
      verified_by=NULL,
      verified_at=v_now,
      cashfree_payment_status='SUCCESS',
      cashfree_payment_id=p_cf_payment_id,
      cashfree_paid_at=v_now,
      cashfree_last_checked_at=v_now,
      gateway_review_required=false,
      gateway_review_reason=NULL,
      updated_at=v_now
  WHERE id=v_payment.id;

  UPDATE public.orders
  SET payment_status='verified',order_status='paid',updated_at=v_now
  WHERE id=v_order.id;

  UPDATE public.cashfree_gateway_events
  SET processing_result='verified',processed_at=v_now
  WHERE id=v_event_id;

  RETURN jsonb_build_object('ok',true,'result','verified','order_id',v_order.id);
END;
$function$


REVOKE ALL ON FUNCTION public.confirm_cashfree_payment(text,text,bigint,text,text,text,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_cashfree_payment(text,text,bigint,text,text,text,text,text)
  TO service_role;

CREATE OR REPLACE FUNCTION public.get_order_status_by_token(p_tracking_token_hash text)
 RETURNS jsonb
 LANGUAGE sql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
  SELECT CASE WHEN o.id IS NULL THEN NULL ELSE jsonb_build_object(
    'order_number',o.order_number,'order_status',o.order_status,'payment_status',o.payment_status,
    'created_at',o.created_at,
    'gateway_review_required',coalesce((
      SELECT p.gateway_review_required FROM public.payments p
      WHERE p.order_id=o.id ORDER BY p.created_at DESC LIMIT 1
    ),false),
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


REVOKE ALL ON FUNCTION public.get_order_status_by_token(text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.get_order_status_by_token(text)
  TO service_role;

COMMIT;
