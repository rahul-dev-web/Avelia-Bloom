-- Phase 13G: GSTIN portal verification gate and registered trade-name support.
BEGIN;
ALTER TABLE public.invoice_settings
  ADD COLUMN IF NOT EXISTS seller_trade_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS seller_gstin_portal_verified boolean NOT NULL DEFAULT false;
CREATE OR REPLACE FUNCTION private.is_valid_gstin(p_gstin text)
RETURNS boolean LANGUAGE plpgsql IMMUTABLE STRICT SET search_path = ''
AS $function$
DECLARE
  v_alphabet constant text := '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  v_total integer := 0;
  v_factor integer;
  v_value integer;
  v_product integer;
  v_expected text;
  v_index integer;
BEGIN
  IF p_gstin !~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$' THEN RETURN false; END IF;
  FOR v_index IN 1..14 LOOP
    v_value := strpos(v_alphabet, substr(p_gstin, v_index, 1)) - 1;
    v_factor := CASE WHEN v_index % 2 = 1 THEN 1 ELSE 2 END;
    v_product := v_value * v_factor;
    v_total := v_total + (v_product / 36) + mod(v_product, 36);
  END LOOP;
  v_expected := substr(v_alphabet, mod(36 - mod(v_total, 36), 36) + 1, 1);
  RETURN substr(p_gstin, 15, 1) = v_expected;
END;
$function$;
REVOKE ALL ON FUNCTION private.is_valid_gstin(text) FROM PUBLIC, anon, authenticated, service_role;
ALTER TABLE public.invoice_settings
  DROP CONSTRAINT IF EXISTS invoice_settings_seller_gstin_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_tax_document_setup_check;
ALTER TABLE public.invoice_settings
  ADD CONSTRAINT invoice_settings_seller_gstin_check CHECK (seller_gstin IS NULL OR private.is_valid_gstin(seller_gstin)),
  ADD CONSTRAINT invoice_settings_tax_document_setup_check
  CHECK (
    document_type = 'payment_receipt'
    OR (
      length(btrim(seller_legal_name)) >= 2 AND length(btrim(seller_address)) >= 5
      AND seller_gstin IS NOT NULL AND seller_gstin_portal_verified IS TRUE
      AND seller_state_code IS NOT NULL AND left(seller_gstin,2) = seller_state_code
      AND gst_invoice_prefix ~ '^[A-Z0-9]{2,3}$'
      AND (
        (document_type='tax_invoice' AND gst_registration_type='regular'
          AND reverse_charge_applicable IS NOT NULL AND e_invoice_status<>'unconfirmed'
          AND shipping_tax_treatment<>'pending_review'
          AND (shipping_tax_treatment<>'taxable' OR (shipping_hsn_code IS NOT NULL AND shipping_gst_rate IS NOT NULL)))
        OR (document_type='bill_of_supply' AND gst_registration_type='composition')
      )
    )
  );
CREATE OR REPLACE FUNCTION private.capture_order_seller_tax_snapshot()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
DECLARE
  v_settings public.invoice_settings%ROWTYPE;
  v_requested_document_type text := coalesce(NEW.tax_snapshot->>'document_type','payment_receipt');
BEGIN
  IF NEW.tax_engine_version = 'gst-v1' THEN
    SELECT * INTO v_settings FROM public.invoice_settings WHERE singleton_key = true;
    IF NOT FOUND THEN
      IF v_requested_document_type <> 'payment_receipt' THEN
        RAISE EXCEPTION 'GST_SETTINGS_REQUIRED' USING ERRCODE='P0001';
      END IF;
      -- Preserve existing receipt-mode checkout when the owner has not configured invoice settings yet.
      NEW.seller_tax_snapshot := jsonb_build_object(
        'document_type','payment_receipt',
        'registration_type','unconfirmed'
      );
      RETURN NEW;
    END IF;
    IF coalesce(v_settings.document_type,'payment_receipt') <> v_requested_document_type THEN
      RAISE EXCEPTION 'GST_SETTINGS_CHANGED_RETRY_CHECKOUT' USING ERRCODE='P0001';
    END IF;
    IF v_settings.document_type IN ('tax_invoice','bill_of_supply') AND (
      v_settings.seller_gstin IS NULL OR v_settings.seller_gstin_portal_verified IS NOT TRUE OR v_settings.seller_state_code IS NULL OR
      left(v_settings.seller_gstin,2) <> v_settings.seller_state_code OR
      length(btrim(v_settings.seller_legal_name)) < 2 OR length(btrim(v_settings.seller_address)) < 5
    ) THEN RAISE EXCEPTION 'GST_SETTINGS_INCOMPLETE' USING ERRCODE='P0001'; END IF;
    IF v_settings.document_type='tax_invoice' AND v_settings.reverse_charge_applicable IS TRUE THEN
      RAISE EXCEPTION 'GST_REVERSE_CHARGE_UNSUPPORTED' USING ERRCODE='P0001';
    END IF;
    IF v_settings.document_type='tax_invoice' AND v_settings.e_invoice_status='required' THEN
      RAISE EXCEPTION 'GST_E_INVOICE_REQUIRED' USING ERRCODE='P0001';
    END IF;
    IF v_settings.document_type='tax_invoice' AND (
      v_settings.reverse_charge_applicable IS NULL OR v_settings.e_invoice_status <> 'not_applicable'
    ) THEN RAISE EXCEPTION 'GST_COMPLIANCE_CONFIRMATION_REQUIRED' USING ERRCODE='P0001'; END IF;

    NEW.seller_tax_snapshot := jsonb_build_object(
      'legal_name',v_settings.seller_legal_name,'trade_name',v_settings.seller_trade_name,'address',v_settings.seller_address,
      'email',nullif(v_settings.seller_email,''),'phone',nullif(v_settings.seller_phone,''),
      'gstin',v_settings.seller_gstin,'gstin_portal_verified',v_settings.seller_gstin_portal_verified,'state_code',v_settings.seller_state_code,
      'document_type',v_settings.document_type,'registration_type',v_settings.gst_registration_type,
      'gst_invoice_prefix',v_settings.gst_invoice_prefix,
      'shipping_tax_treatment',v_settings.shipping_tax_treatment,
      'shipping_hsn_code',v_settings.shipping_hsn_code,'shipping_gst_rate',v_settings.shipping_gst_rate,
      'shipping_cess_rate',v_settings.shipping_cess_rate,'shipping_price_tax_mode',v_settings.shipping_price_tax_mode,
      'reverse_charge_applicable',v_settings.reverse_charge_applicable,'e_invoice_status',v_settings.e_invoice_status
    );
  END IF;
  RETURN NEW;
END;
$function$;
REVOKE ALL ON FUNCTION private.capture_order_seller_tax_snapshot() FROM PUBLIC, anon, authenticated, service_role;
CREATE OR REPLACE FUNCTION private.queue_invoice_for_paid_order(p_order_id uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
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

  IF v_order.tax_engine_version='gst-v1' THEN
    v_seller := v_order.seller_tax_snapshot;
    v_document_type := coalesce(v_seller->>'document_type','payment_receipt');
  ELSE
    v_document_type := coalesce(v_settings.document_type,'payment_receipt');
    v_seller := jsonb_build_object('legal_name',v_settings.seller_legal_name,'address',v_settings.seller_address,
      'email',nullif(v_settings.seller_email,''),'phone',nullif(v_settings.seller_phone,''),
      'gstin',v_settings.seller_gstin,'gstin_portal_verified',v_settings.seller_gstin_portal_verified,'state_code',v_settings.seller_state_code,'trade_name',v_settings.seller_trade_name,
      'document_type',v_document_type,'registration_type',v_settings.gst_registration_type);
  END IF;

  IF v_document_type='tax_invoice' AND (
    v_seller->>'registration_type'<>'regular' OR v_seller->>'gstin_portal_verified'<>'true' OR nullif(v_seller->>'gstin','') IS NULL
    OR nullif(v_seller->>'state_code','') IS NULL OR v_order.place_of_supply_state_code IS NULL
    OR coalesce(v_seller->>'reverse_charge_applicable','') NOT IN ('true','false')
    OR coalesce(v_seller->>'e_invoice_status','unconfirmed') <> 'not_applicable'
    OR EXISTS(SELECT 1 FROM public.order_items oi WHERE oi.order_id=p_order_id AND (oi.hsn_code_snapshot IS NULL OR oi.gst_rate_snapshot IS NULL))
    OR (v_order.shipping_taxable_value_paise>0 AND nullif(v_seller->>'shipping_hsn_code','') IS NULL)
  ) THEN RETURN NULL; END IF;
  IF v_document_type='bill_of_supply' AND (
    v_seller->>'registration_type'<>'composition' OR v_seller->>'gstin_portal_verified'<>'true' OR nullif(v_seller->>'gstin','') IS NULL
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
  ) ORDER BY oi.created_at,oi.id),'[]'::jsonb)
  INTO v_items FROM public.order_items oi WHERE oi.order_id=p_order_id;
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
    v_invoice_number:=upper(coalesce(v_seller->>'gst_invoice_prefix','AVB'))||'/'||v_fy||'/'||lpad(v_sequence::text,6,'0');
    IF length(v_invoice_number)>16 THEN RAISE EXCEPTION 'GST_DOCUMENT_NUMBER_TOO_LONG' USING ERRCODE='22023'; END IF;
  END IF;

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
REVOKE ALL ON FUNCTION private.queue_invoice_for_paid_order(uuid) FROM PUBLIC, anon, authenticated, service_role;
GRANT EXECUTE ON FUNCTION private.queue_invoice_for_paid_order(uuid) TO service_role;
COMMENT ON COLUMN public.invoice_settings.seller_trade_name IS
  'Trading name from GST registration certificate; distinct from legal proprietor name.';
COMMENT ON COLUMN public.invoice_settings.seller_gstin_portal_verified IS
  'Owner attestation that GSTIN status and registered identity were checked against the GST Portal. False blocks GST document issue.';
COMMIT;