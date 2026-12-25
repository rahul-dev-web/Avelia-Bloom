-- Phase 13B: server-side GST checkout, tax snapshots and financial-year document numbering.
BEGIN;
ALTER TABLE public.invoice_settings
  ADD COLUMN IF NOT EXISTS shipping_price_tax_mode text NOT NULL DEFAULT 'exclusive',
  ADD COLUMN IF NOT EXISTS shipping_cess_rate numeric(5,2) NOT NULL DEFAULT 0;
ALTER TABLE public.invoice_settings
  DROP CONSTRAINT IF EXISTS invoice_settings_shipping_price_tax_mode_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_shipping_cess_rate_check;
ALTER TABLE public.invoice_settings
  ADD CONSTRAINT invoice_settings_shipping_price_tax_mode_check CHECK (shipping_price_tax_mode IN ('inclusive','exclusive')),
  ADD CONSTRAINT invoice_settings_shipping_cess_rate_check CHECK (shipping_cess_rate >= 0 AND shipping_cess_rate <= 100);
ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS shipping_taxable_value_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shipping_cgst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shipping_sgst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shipping_igst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS shipping_cess_paise bigint NOT NULL DEFAULT 0;
CREATE TABLE IF NOT EXISTS private.invoice_fy_sequences (
  financial_year text PRIMARY KEY CHECK (financial_year ~ '^[0-9]{2}-[0-9]{2}$'),
  last_number bigint NOT NULL DEFAULT 0 CHECK (last_number >= 0 AND last_number <= 999999),
  updated_at timestamptz NOT NULL DEFAULT now()
);
REVOKE ALL ON TABLE private.invoice_fy_sequences FROM PUBLIC, anon, authenticated, service_role;

CREATE OR REPLACE FUNCTION private.guard_legacy_checkout_when_tax_enabled()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_document_type text;
BEGIN
  SELECT document_type INTO v_document_type FROM public.invoice_settings WHERE singleton_key = true;
  IF coalesce(v_document_type,'payment_receipt') <> 'payment_receipt'
    AND coalesce(NEW.tax_engine_version,'') <> 'gst-v1' THEN
    RAISE EXCEPTION 'GST_CHECKOUT_UPGRADE_REQUIRED' USING ERRCODE='55000';
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.guard_legacy_checkout_when_tax_enabled() FROM PUBLIC,anon,authenticated,service_role;
DROP TRIGGER IF EXISTS orders_require_gst_checkout_engine ON public.orders;
CREATE TRIGGER orders_require_gst_checkout_engine BEFORE INSERT ON public.orders
FOR EACH ROW EXECUTE FUNCTION private.guard_legacy_checkout_when_tax_enabled();

CREATE OR REPLACE FUNCTION public.create_checkout_order_gst(
  p_idempotency_key uuid,p_request_fingerprint text,p_tracking_token_hash text,p_order_number text,
  p_payment_reference text,p_rate_key_hash text,p_customer_name text,p_customer_phone text,
  p_customer_email text,p_shipping_address jsonb,p_billing_address jsonb,p_shipping_pincode text,
  p_place_of_supply_state_code text,p_buyer_gstin text,p_customer_note text,p_items jsonb,
  p_whatsapp_opt_in boolean DEFAULT false
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_request public.checkout_requests%ROWTYPE;
  v_item jsonb;
  v_snapshot jsonb;
  v_snapshots jsonb := '[]'::jsonb;
  v_variant record;
  v_rule public.shipping_serviceability_rules%ROWTYPE;
  v_upi public.upi_payment_profiles%ROWTYPE;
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
  SELECT * INTO v_request FROM public.checkout_requests WHERE idempotency_key=p_idempotency_key FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'IDEMPOTENCY_CLAIM_FAILED' USING ERRCODE='P0001'; END IF;
  IF v_request.request_fingerprint <> p_request_fingerprint THEN
    RAISE EXCEPTION 'IDEMPOTENCY_PAYLOAD_MISMATCH' USING ERRCODE='P0001';
  END IF;
  IF v_request.request_state='completed' AND v_request.order_id IS NOT NULL THEN
    UPDATE public.orders SET public_tracking_token_hash=p_tracking_token_hash,
      public_tracking_token_issued_at=v_now,public_tracking_token_expires_at=v_now + interval '90 days',
      public_tracking_token_revoked_at=NULL,public_tracking_token_version=public_tracking_token_version+1
    WHERE id=v_request.order_id RETURNING * INTO v_order;
    SELECT * INTO v_payment FROM public.payments WHERE order_id=v_order.id ORDER BY created_at DESC LIMIT 1;
    SELECT * INTO v_upi FROM public.upi_payment_profiles WHERE singleton_key=true;
    IF p_whatsapp_opt_in THEN PERFORM private.record_whatsapp_checkout_consent(v_order.id, v_order.customer_phone); END IF;
    RETURN jsonb_build_object('ok',true,'replayed',true,'order_id',v_order.id,'order_number',v_order.order_number,
      'subtotal_paise',v_order.subtotal_paise,'shipping_paise',v_order.shipping_paise,
      'shipping_total_paise',v_order.shipping_paise + v_order.shipping_cgst_paise + v_order.shipping_sgst_paise + v_order.shipping_igst_paise + v_order.shipping_cess_paise,
      'taxable_value_paise',v_order.taxable_value_paise,'cgst_paise',v_order.cgst_paise,'sgst_paise',v_order.sgst_paise,
      'igst_paise',v_order.igst_paise,'cess_paise',v_order.cess_paise,'tax_total_paise',v_order.tax_total_paise,
      'total_paise',v_order.total_paise,'currency',v_order.currency,'document_type',v_document_type,
      'payment_reference',v_payment.reference,'payment_status',v_payment.payment_status,
      'upi_payee_name',v_upi.payee_name,'upi_id',v_upi.upi_id,'qr_storage_path',v_upi.qr_storage_path);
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
  SELECT * INTO v_upi FROM public.upi_payment_profiles
  WHERE singleton_key=true AND is_enabled=true AND verified_by IS NOT NULL AND verified_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'UPI_PROFILE_NOT_READY' USING ERRCODE='P0001'; END IF;

  FOR v_item IN SELECT value FROM jsonb_array_elements(p_items) AS items(value) ORDER BY value->>'variantId'
  LOOP
    IF coalesce(v_item->>'productId','') !~* '^[0-9a-f-]{36}$'
      OR coalesce(v_item->>'variantId','') !~* '^[0-9a-f-]{36}$'
      OR coalesce(v_item->>'quantity','') !~ '^[0-9]{1,2}$'
    THEN RAISE EXCEPTION 'INVALID_CHECKOUT_ITEM' USING ERRCODE='22023'; END IF;
    v_qty := (v_item->>'quantity')::integer;
    IF v_qty < 1 OR v_qty > 99 THEN RAISE EXCEPTION 'INVALID_CHECKOUT_QUANTITY' USING ERRCODE='22023'; END IF;
    IF EXISTS (SELECT 1 FROM jsonb_array_elements(v_snapshots) AS existing(value) WHERE existing.value->>'variant_id' = v_item->>'variantId') THEN
      RAISE EXCEPTION 'DUPLICATE_VARIANT_LINE' USING ERRCODE='22023';
    END IF;
    SELECT v.id AS variant_id,v.product_id,v.sku,v.label AS variant_label,v.colour,v.design,
      v.price_paise,v.inventory_quantity,v.inventory_mode,p.name AS product_name,p.slug AS product_slug,
      v.hsn_code,v.gst_rate,v.cess_rate,v.price_tax_mode,v.uqc_code
    INTO v_variant
    FROM public.product_variants v JOIN public.store_products p ON p.id=v.product_id
    WHERE v.id=(v_item->>'variantId')::uuid AND v.product_id=(v_item->>'productId')::uuid
      AND v.is_active AND p.publication_status='active'
    FOR UPDATE OF v;
    IF NOT FOUND OR v_variant.price_paise IS NULL THEN RAISE EXCEPTION 'PRODUCT_OR_VARIANT_UNAVAILABLE' USING ERRCODE='P0001'; END IF;
    IF v_variant.inventory_mode='tracked' THEN
      SELECT coalesce(sum(quantity),0)::integer INTO v_reserved FROM public.inventory_reservations
      WHERE variant_id=v_variant.variant_id AND reservation_status='reserved' AND expires_at>v_now;
      IF v_variant.inventory_quantity - v_reserved < v_qty THEN RAISE EXCEPTION 'INSUFFICIENT_STOCK' USING ERRCODE='P0001'; END IF;
    END IF;

    v_line_gross := v_variant.price_paise * v_qty;
    v_line_taxable := v_line_gross;
    v_line_gst := 0; v_line_cess := 0; v_line_cgst := 0; v_line_sgst := 0; v_line_igst := 0;
    v_line_tax_mode := 'inclusive';
    IF v_document_type = 'tax_invoice' THEN
      IF v_variant.hsn_code IS NULL OR v_variant.gst_rate IS NULL THEN RAISE EXCEPTION 'GST_PRODUCT_CLASSIFICATION_REQUIRED' USING ERRCODE='P0001'; END IF;
      v_line_tax_mode := v_variant.price_tax_mode;
      v_combined_rate := v_variant.gst_rate + v_variant.cess_rate;
      IF v_line_tax_mode='inclusive' AND v_combined_rate>0 THEN
        v_line_taxable := round(v_line_gross*100/(100+v_combined_rate),0)::bigint;
        v_line_cess := round(v_line_taxable*v_variant.cess_rate/100,0)::bigint;
        v_line_gst := v_line_gross-v_line_taxable-v_line_cess;
      ELSE
        v_line_taxable := v_line_gross;
        v_line_gst := round(v_line_taxable*v_variant.gst_rate/100,0)::bigint;
        v_line_cess := round(v_line_taxable*v_variant.cess_rate/100,0)::bigint;
      END IF;
      IF v_interstate THEN v_line_igst := v_line_gst;
      ELSE v_line_cgst := floor(v_line_gst::numeric/2)::bigint; v_line_sgst := v_line_gst-v_line_cgst; END IF;
      v_cgst := v_cgst+v_line_cgst; v_sgst := v_sgst+v_line_sgst; v_igst := v_igst+v_line_igst; v_cess := v_cess+v_line_cess;
    ELSIF v_document_type='bill_of_supply' AND v_variant.hsn_code IS NULL THEN
      RAISE EXCEPTION 'GST_PRODUCT_HSN_REQUIRED' USING ERRCODE='P0001';
    END IF;

    v_subtotal := v_subtotal+v_line_taxable;
    IF v_gst_mode THEN v_taxable_total := v_taxable_total+v_line_taxable; END IF;
    v_snapshots := v_snapshots||jsonb_build_array(jsonb_build_object(
      'product_id',v_variant.product_id,'variant_id',v_variant.variant_id,'product_name',v_variant.product_name,
      'product_slug',v_variant.product_slug,'variant_label',v_variant.variant_label,'sku',v_variant.sku,
      'colour',v_variant.colour,'design',v_variant.design,'unit_price_paise',v_variant.price_paise,
      'quantity',v_qty,'line_total_paise',v_line_taxable,'gross_line_paise',v_line_gross,
      'taxable_value_paise',v_line_taxable,'cgst_paise',v_line_cgst,'sgst_paise',v_line_sgst,
      'igst_paise',v_line_igst,'cess_paise',v_line_cess,'hsn_code',v_variant.hsn_code,
      'gst_rate',v_variant.gst_rate,'cess_rate',v_variant.cess_rate,'price_tax_mode',v_line_tax_mode,
      'uqc_code',v_variant.uqc_code,'inventory_mode',v_variant.inventory_mode));
  END LOOP;

  v_shipping := CASE WHEN v_rule.free_shipping_min_order_paise IS NOT NULL AND v_subtotal>=v_rule.free_shipping_min_order_paise THEN 0 ELSE v_rule.shipping_fee_paise END;
  IF v_document_type='tax_invoice' AND v_shipping>0 THEN
    IF v_settings.shipping_tax_treatment='pending_review' THEN RAISE EXCEPTION 'GST_SHIPPING_TREATMENT_REQUIRED' USING ERRCODE='P0001';
    ELSIF v_settings.shipping_tax_treatment='taxable' THEN
      IF v_settings.shipping_hsn_code IS NULL OR v_settings.shipping_gst_rate IS NULL THEN RAISE EXCEPTION 'GST_SHIPPING_CLASSIFICATION_REQUIRED' USING ERRCODE='P0001'; END IF;
      v_ship_rate:=v_settings.shipping_gst_rate; v_ship_cess_rate:=v_settings.shipping_cess_rate;
      v_combined_rate:=v_ship_rate+v_ship_cess_rate;
      IF v_settings.shipping_price_tax_mode='inclusive' AND v_combined_rate>0 THEN
        v_ship_base:=round(v_shipping*100/(100+v_combined_rate),0)::bigint;
        v_ship_cess:=round(v_ship_base*v_ship_cess_rate/100,0)::bigint;
        v_ship_tax:=v_shipping-v_ship_base; v_ship_gst:=v_ship_tax-v_ship_cess;
      ELSE
        v_ship_base:=v_shipping; v_ship_gst:=round(v_ship_base*v_ship_rate/100,0)::bigint;
        v_ship_cess:=round(v_ship_base*v_ship_cess_rate/100,0)::bigint;
      END IF;
      v_shipping:=v_ship_base; v_shipping_taxable:=v_ship_base;
      IF v_interstate THEN v_shipping_igst:=v_ship_gst;
      ELSE v_shipping_cgst:=floor(v_ship_gst::numeric/2)::bigint; v_shipping_sgst:=v_ship_gst-v_shipping_cgst; END IF;
      v_cess:=v_cess+v_ship_cess; v_cgst:=v_cgst+v_shipping_cgst; v_sgst:=v_sgst+v_shipping_sgst; v_igst:=v_igst+v_shipping_igst;
    END IF;
  END IF;
  v_tax_total:=v_cgst+v_sgst+v_igst+v_cess;
  v_total:=v_subtotal+v_shipping+v_tax_total;
  IF v_total<0 OR v_total>9000000000000000 THEN RAISE EXCEPTION 'CHECKOUT_TOTAL_INVALID' USING ERRCODE='22003'; END IF;

  INSERT INTO public.orders(
    order_number,public_tracking_token_hash,public_tracking_token_issued_at,public_tracking_token_expires_at,
    customer_name,customer_phone,customer_email,shipping_address,billing_address,shipping_pincode,
    buyer_gstin,place_of_supply_state_code,order_status,payment_status,subtotal_paise,discount_paise,
    shipping_paise,total_paise,currency,customer_note,taxable_value_paise,cgst_paise,sgst_paise,igst_paise,
    cess_paise,tax_total_paise,shipping_taxable_value_paise,shipping_cgst_paise,shipping_sgst_paise,
    shipping_igst_paise,shipping_cess_paise,tax_snapshot,tax_engine_version
  ) VALUES(
    p_order_number,p_tracking_token_hash,v_now,v_now+interval '90 days',btrim(p_customer_name),p_customer_phone,
    nullif(btrim(coalesce(p_customer_email,'')),''),p_shipping_address,v_billing_address,p_shipping_pincode,v_buyer_gstin,
    CASE WHEN v_gst_mode THEN p_place_of_supply_state_code ELSE NULL END,'pending_payment','pending',
    v_subtotal,0,v_shipping,v_total,'INR',nullif(left(coalesce(p_customer_note,''),500),''),
    v_taxable_total,v_cgst,v_sgst,v_igst,v_cess,v_tax_total,v_shipping_taxable,v_shipping_cgst,v_shipping_sgst,
    v_shipping_igst,v_shipping_cess,
    jsonb_build_object('engine','gst-v1','document_type',v_document_type,'seller_state_code',v_settings.seller_state_code,
      'place_of_supply_state_code',p_place_of_supply_state_code,'interstate',v_interstate,
      'shipping_tax_treatment',v_settings.shipping_tax_treatment,'shipping_price_tax_mode',v_settings.shipping_price_tax_mode),
    'gst-v1'
  ) RETURNING id INTO v_order_id;

  FOR v_snapshot IN SELECT value FROM jsonb_array_elements(v_snapshots) AS s(value)
  LOOP
    INSERT INTO public.order_items(
      order_id,product_id,variant_id,product_name_snapshot,product_slug_snapshot,variant_label_snapshot,
      sku_snapshot,colour_snapshot,design_snapshot,unit_price_paise,quantity,line_total_paise,
      hsn_code_snapshot,gst_rate_snapshot,cess_rate_snapshot,price_tax_mode_snapshot,uqc_code_snapshot,
      taxable_value_paise,cgst_paise,sgst_paise,igst_paise,cess_paise
    ) VALUES(
      v_order_id,(v_snapshot->>'product_id')::uuid,(v_snapshot->>'variant_id')::uuid,v_snapshot->>'product_name',
      v_snapshot->>'product_slug',v_snapshot->>'variant_label',v_snapshot->>'sku',v_snapshot->>'colour',v_snapshot->>'design',
      (v_snapshot->>'unit_price_paise')::bigint,(v_snapshot->>'quantity')::integer,(v_snapshot->>'line_total_paise')::bigint,
      nullif(v_snapshot->>'hsn_code',''),nullif(v_snapshot->>'gst_rate','')::numeric,coalesce((v_snapshot->>'cess_rate')::numeric,0),
      coalesce(v_snapshot->>'price_tax_mode','inclusive'),coalesce(v_snapshot->>'uqc_code','NOS'),
      (v_snapshot->>'taxable_value_paise')::bigint,(v_snapshot->>'cgst_paise')::bigint,(v_snapshot->>'sgst_paise')::bigint,
      (v_snapshot->>'igst_paise')::bigint,(v_snapshot->>'cess_paise')::bigint
    );
    IF v_snapshot->>'inventory_mode'='tracked' THEN
      INSERT INTO public.inventory_reservations(order_id,variant_id,quantity,reservation_status,expires_at)
      VALUES(v_order_id,(v_snapshot->>'variant_id')::uuid,(v_snapshot->>'quantity')::integer,'reserved',v_now+interval '30 minutes');
    END IF;
  END LOOP;

  INSERT INTO public.payments(order_id,method,payment_status,amount_paise,reference,reference_scope)
  VALUES(v_order_id,'upi_manual','pending',v_total,p_payment_reference,lower(btrim(v_upi.upi_id)));
  IF p_whatsapp_opt_in THEN PERFORM private.record_whatsapp_checkout_consent(v_order_id,p_customer_phone); END IF;
  UPDATE public.checkout_requests SET request_state='completed',order_id=v_order_id,updated_at=v_now WHERE idempotency_key=p_idempotency_key;
  RETURN jsonb_build_object('ok',true,'replayed',false,'order_id',v_order_id,'order_number',p_order_number,
    'subtotal_paise',v_subtotal,'shipping_paise',v_shipping,'shipping_total_paise',v_shipping+v_shipping_cgst+v_shipping_sgst+v_shipping_igst+v_shipping_cess,
    'taxable_value_paise',v_taxable_total,'cgst_paise',v_cgst,'sgst_paise',v_sgst,'igst_paise',v_igst,
    'cess_paise',v_cess,'tax_total_paise',v_tax_total,'total_paise',v_total,'currency','INR','document_type',v_document_type,
    'payment_reference',p_payment_reference,'payment_status','pending','upi_payee_name',v_upi.payee_name,
    'upi_id',v_upi.upi_id,'qr_storage_path',v_upi.qr_storage_path);
END;
$function$;
REVOKE ALL ON FUNCTION public.create_checkout_order_gst(uuid,text,text,text,text,text,text,text,text,jsonb,jsonb,text,text,text,text,jsonb,boolean) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.create_checkout_order_gst(uuid,text,text,text,text,text,text,text,text,jsonb,jsonb,text,text,text,text,jsonb,boolean) TO service_role;

CREATE OR REPLACE FUNCTION private.queue_invoice_for_paid_order(p_order_id uuid)
RETURNS uuid LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_settings public.invoice_settings%ROWTYPE;
  v_invoice_id uuid;
  v_invoice_number text;
  v_items jsonb;
  v_sequence bigint;
  v_fy_start integer;
  v_fy text;
  v_document_date timestamptz := now();
  v_document_type text;
  v_seller jsonb;
  v_buyer jsonb;
  v_totals jsonb;
BEGIN
  SELECT * INTO v_order FROM public.orders WHERE id=p_order_id FOR UPDATE;
  IF NOT FOUND OR v_order.order_status<>'paid' OR v_order.payment_status<>'verified' THEN RETURN NULL; END IF;
  SELECT * INTO v_settings FROM public.invoice_settings WHERE singleton_key=true;
  IF NOT FOUND OR length(btrim(v_settings.seller_legal_name))<2 OR length(btrim(v_settings.seller_address))<5 THEN RETURN NULL; END IF;
  v_document_type:=coalesce(v_settings.document_type,'payment_receipt');
  IF v_document_type<>'payment_receipt' AND v_order.tax_engine_version<>'gst-v1' THEN RETURN NULL; END IF;
  IF v_document_type='tax_invoice' AND (
    v_settings.gst_registration_type<>'regular' OR v_settings.seller_gstin IS NULL OR v_order.place_of_supply_state_code IS NULL
    OR EXISTS(SELECT 1 FROM public.order_items oi WHERE oi.order_id=p_order_id AND (oi.hsn_code_snapshot IS NULL OR oi.gst_rate_snapshot IS NULL))
  ) THEN RETURN NULL; END IF;
  IF v_document_type='bill_of_supply' AND (
    v_settings.gst_registration_type<>'composition' OR v_settings.seller_gstin IS NULL
    OR EXISTS(SELECT 1 FROM public.order_items oi WHERE oi.order_id=p_order_id AND oi.hsn_code_snapshot IS NULL)
  ) THEN RETURN NULL; END IF;
  SELECT id INTO v_invoice_id FROM public.invoice_documents WHERE order_id=p_order_id;
  IF v_invoice_id IS NOT NULL THEN RETURN v_invoice_id; END IF;
  SELECT coalesce(jsonb_agg(jsonb_build_object(
    'product_name',oi.product_name_snapshot,'variant_label',oi.variant_label_snapshot,'sku',oi.sku_snapshot,
    'colour',oi.colour_snapshot,'design',oi.design_snapshot,'unit_price_paise',oi.unit_price_paise,
    'quantity',oi.quantity,'line_total_paise',oi.line_total_paise,'hsn_code',oi.hsn_code_snapshot,
    'gst_rate',oi.gst_rate_snapshot,'cess_rate',oi.cess_rate_snapshot,'price_tax_mode',oi.price_tax_mode_snapshot,
    'uqc_code',oi.uqc_code_snapshot,'taxable_value_paise',oi.taxable_value_paise,'cgst_paise',oi.cgst_paise,
    'sgst_paise',oi.sgst_paise,'igst_paise',oi.igst_paise,'cess_paise',oi.cess_paise
  ) ORDER BY oi.created_at,oi.id),'[]'::jsonb) INTO v_items FROM public.order_items oi WHERE oi.order_id=p_order_id;
  IF jsonb_array_length(v_items)=0 THEN RETURN NULL; END IF;

  IF v_document_type='payment_receipt' THEN
    v_sequence:=nextval('public.invoice_document_number_seq');
    v_invoice_number:=upper(btrim(v_settings.invoice_prefix))||'-'||to_char(v_document_date AT TIME ZONE 'Asia/Kolkata','YYYY')||'-'||lpad(v_sequence::text,6,'0');
  ELSE
    IF v_document_type NOT IN ('tax_invoice','bill_of_supply') THEN RETURN NULL; END IF;
    v_fy_start:=extract(year from v_document_date AT TIME ZONE 'Asia/Kolkata')::integer;
    IF extract(month from v_document_date AT TIME ZONE 'Asia/Kolkata')::integer<4 THEN v_fy_start:=v_fy_start-1; END IF;
    v_fy:=right(v_fy_start::text,2)||'-'||right((v_fy_start+1)::text,2);
    INSERT INTO private.invoice_fy_sequences(financial_year,last_number,updated_at) VALUES(v_fy,1,now())
      ON CONFLICT(financial_year) DO UPDATE SET last_number=private.invoice_fy_sequences.last_number+1,updated_at=now()
      RETURNING last_number INTO v_sequence;
    IF v_sequence>999999 THEN RAISE EXCEPTION 'GST_DOCUMENT_SEQUENCE_EXHAUSTED' USING ERRCODE='22003'; END IF;
    v_invoice_number:=upper(v_settings.gst_invoice_prefix)||'/'||v_fy||'/'||lpad(v_sequence::text,6,'0');
    IF length(v_invoice_number)>16 THEN RAISE EXCEPTION 'GST_DOCUMENT_NUMBER_TOO_LONG' USING ERRCODE='22023'; END IF;
  END IF;

  v_seller:=jsonb_build_object('legal_name',v_settings.seller_legal_name,'address',v_settings.seller_address,
    'email',nullif(v_settings.seller_email,''),'phone',nullif(v_settings.seller_phone,''),
    'gstin',v_settings.seller_gstin,'state_code',v_settings.seller_state_code,
    'document_type',v_document_type,'registration_type',v_settings.gst_registration_type);
  v_buyer:=jsonb_build_object('name',v_order.customer_name,'phone',v_order.customer_phone,'email',v_order.customer_email,
    'address',v_order.billing_address,'shipping_address',v_order.shipping_address,'pincode',v_order.shipping_pincode,
    'gstin',v_order.buyer_gstin,'place_of_supply_state_code',v_order.place_of_supply_state_code);
  v_totals:=jsonb_build_object('subtotal_paise',v_order.subtotal_paise,'discount_paise',v_order.discount_paise,
    'shipping_paise',v_order.shipping_paise,'shipping_taxable_value_paise',v_order.shipping_taxable_value_paise,
    'shipping_cgst_paise',v_order.shipping_cgst_paise,'shipping_sgst_paise',v_order.shipping_sgst_paise,
    'shipping_igst_paise',v_order.shipping_igst_paise,'shipping_cess_paise',v_order.shipping_cess_paise,
    'taxable_value_paise',v_order.taxable_value_paise,'cgst_paise',v_order.cgst_paise,'sgst_paise',v_order.sgst_paise,
    'igst_paise',v_order.igst_paise,'cess_paise',v_order.cess_paise,'tax_total_paise',v_order.tax_total_paise,
    'total_paise',v_order.total_paise,'currency',v_order.currency,'tax_snapshot',v_order.tax_snapshot);
  INSERT INTO public.invoice_documents(order_id,invoice_number,document_type,status,seller_snapshot,buyer_snapshot,items_snapshot,totals_snapshot,issued_at)
  VALUES(p_order_id,v_invoice_number,v_document_type,'pending_pdf',v_seller,v_buyer,v_items,v_totals,v_document_date)
  ON CONFLICT(order_id) DO NOTHING RETURNING id INTO v_invoice_id;
  IF v_invoice_id IS NULL THEN SELECT id INTO v_invoice_id FROM public.invoice_documents WHERE order_id=p_order_id; END IF;
  RETURN v_invoice_id;
END;
$function$;
REVOKE ALL ON FUNCTION private.queue_invoice_for_paid_order(uuid) FROM PUBLIC,anon,authenticated,service_role;
GRANT EXECUTE ON FUNCTION private.queue_invoice_for_paid_order(uuid) TO service_role;

CREATE OR REPLACE FUNCTION private.queue_invoice_when_order_paid()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_auto_issue boolean;
BEGIN
  IF NEW.order_status='paid' AND NEW.payment_status='verified'
    AND (OLD.order_status IS DISTINCT FROM NEW.order_status OR OLD.payment_status IS DISTINCT FROM NEW.payment_status) THEN
    SELECT auto_issue_enabled INTO v_auto_issue FROM public.invoice_settings WHERE singleton_key=true;
    IF coalesce(v_auto_issue,false) THEN PERFORM private.queue_invoice_for_paid_order(NEW.id); END IF;
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.queue_invoice_when_order_paid() FROM PUBLIC,anon,authenticated,service_role;
COMMIT;