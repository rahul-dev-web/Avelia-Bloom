-- Phase 13C: require owner/CA confirmation for reverse charge and e-invoice status.
BEGIN;
ALTER TABLE public.invoice_settings
  ADD COLUMN IF NOT EXISTS reverse_charge_applicable boolean,
  ADD COLUMN IF NOT EXISTS e_invoice_status text NOT NULL DEFAULT 'unconfirmed';
ALTER TABLE public.invoice_settings
  DROP CONSTRAINT IF EXISTS invoice_settings_e_invoice_status_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_tax_document_setup_check;
ALTER TABLE public.invoice_settings
  ADD CONSTRAINT invoice_settings_e_invoice_status_check CHECK (e_invoice_status IN ('unconfirmed','not_applicable','required')),
  ADD CONSTRAINT invoice_settings_tax_document_setup_check
  CHECK (
    document_type='payment_receipt'
    OR (
      length(btrim(seller_legal_name))>=2 AND length(btrim(seller_address))>=5
      AND seller_gstin IS NOT NULL AND seller_state_code IS NOT NULL
      AND left(seller_gstin,2)=seller_state_code AND gst_invoice_prefix ~ '^[A-Z0-9]{2,3}$'
      AND (
        (document_type='tax_invoice' AND gst_registration_type='regular'
          AND reverse_charge_applicable IS NOT NULL AND e_invoice_status<>'unconfirmed'
          AND shipping_tax_treatment<>'pending_review'
          AND (shipping_tax_treatment<>'taxable' OR (shipping_hsn_code IS NOT NULL AND shipping_gst_rate IS NOT NULL)))
        OR
        (document_type='bill_of_supply' AND gst_registration_type='composition')
      )
    )
  );
COMMENT ON COLUMN public.invoice_settings.reverse_charge_applicable IS 'Must be explicitly confirmed by the client/CA before a GST tax invoice can be issued.';
COMMENT ON COLUMN public.invoice_settings.e_invoice_status IS 'Unconfirmed blocks tax invoice issue; required blocks until a compliant IRP/IRN integration is deployed; not_applicable is the CA-confirmed status.';
COMMIT;