-- Phase 13F: preserve non-GST receipt checkout before invoice settings exist.
-- A missing invoice_settings row means the safe document mode is payment_receipt;
-- GST modes still require a complete configured seller profile.
CREATE OR REPLACE FUNCTION private.capture_order_seller_tax_snapshot()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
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
      v_settings.seller_gstin IS NULL OR v_settings.seller_state_code IS NULL OR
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
      'legal_name',v_settings.seller_legal_name,'address',v_settings.seller_address,
      'email',nullif(v_settings.seller_email,''),'phone',nullif(v_settings.seller_phone,''),
      'gstin',v_settings.seller_gstin,'state_code',v_settings.seller_state_code,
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
REVOKE ALL ON FUNCTION private.capture_order_seller_tax_snapshot() FROM PUBLIC,anon,authenticated,service_role;
