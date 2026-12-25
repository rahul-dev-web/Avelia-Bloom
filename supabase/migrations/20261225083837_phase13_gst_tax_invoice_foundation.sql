-- Phase 13A: GST tax-invoice data foundation.
-- All GST issuance remains opt-in and OFF until the client/CA confirms registration,
-- seller identity, tax classifications and shipping-tax treatment.
BEGIN;

ALTER TABLE public.invoice_settings
  ADD COLUMN IF NOT EXISTS gst_registration_type text NOT NULL DEFAULT 'unconfirmed',
  ADD COLUMN IF NOT EXISTS seller_gstin text,
  ADD COLUMN IF NOT EXISTS seller_state_code text,
  ADD COLUMN IF NOT EXISTS gst_invoice_prefix text NOT NULL DEFAULT 'AVB',
  ADD COLUMN IF NOT EXISTS shipping_tax_treatment text NOT NULL DEFAULT 'pending_review',
  ADD COLUMN IF NOT EXISTS shipping_hsn_code text,
  ADD COLUMN IF NOT EXISTS shipping_gst_rate numeric(5,2),
  ADD COLUMN IF NOT EXISTS e_invoice_required boolean NOT NULL DEFAULT false;

ALTER TABLE public.invoice_settings
  DROP CONSTRAINT IF EXISTS invoice_settings_document_type_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_gst_registration_type_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_seller_gstin_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_seller_state_code_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_shipping_tax_treatment_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_shipping_gst_rate_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_shipping_hsn_check,
  DROP CONSTRAINT IF EXISTS invoice_settings_tax_document_setup_check;

ALTER TABLE public.invoice_settings
  ADD CONSTRAINT invoice_settings_document_type_check
    CHECK (document_type IN ('payment_receipt','tax_invoice','bill_of_supply')),
  ADD CONSTRAINT invoice_settings_gst_registration_type_check
    CHECK (gst_registration_type IN ('unconfirmed','regular','composition')),
  ADD CONSTRAINT invoice_settings_seller_gstin_check
    CHECK (seller_gstin IS NULL OR seller_gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  ADD CONSTRAINT invoice_settings_seller_state_code_check
    CHECK (seller_state_code IS NULL OR seller_state_code ~ '^(0[1-9]|[12][0-9]|3[0-8]|97)$'),
  ADD CONSTRAINT invoice_settings_shipping_tax_treatment_check
    CHECK (shipping_tax_treatment IN ('pending_review','not_applicable','taxable')),
  ADD CONSTRAINT invoice_settings_shipping_gst_rate_check
    CHECK (shipping_gst_rate IS NULL OR (shipping_gst_rate >= 0 AND shipping_gst_rate <= 100)),
  ADD CONSTRAINT invoice_settings_shipping_hsn_check
    CHECK (shipping_hsn_code IS NULL OR shipping_hsn_code ~ '^[0-9]{4}([0-9]{2})?([0-9]{2})?$'),
  ADD CONSTRAINT invoice_settings_tax_document_setup_check
    CHECK (
      document_type = 'payment_receipt'
      OR (
        length(btrim(seller_legal_name)) >= 2
        AND length(btrim(seller_address)) >= 5
        AND seller_gstin IS NOT NULL
        AND seller_state_code IS NOT NULL
        AND left(seller_gstin,2) = seller_state_code
        AND gst_invoice_prefix ~ '^[A-Z0-9]{2,3}$'
        AND (
          (document_type = 'tax_invoice' AND gst_registration_type = 'regular'
            AND shipping_tax_treatment <> 'pending_review'
            AND (shipping_tax_treatment <> 'taxable' OR (shipping_hsn_code IS NOT NULL AND shipping_gst_rate IS NOT NULL)))
          OR
          (document_type = 'bill_of_supply' AND gst_registration_type = 'composition')
        )
      )
    );

ALTER TABLE public.product_variants
  ADD COLUMN IF NOT EXISTS hsn_code text,
  ADD COLUMN IF NOT EXISTS gst_rate numeric(5,2),
  ADD COLUMN IF NOT EXISTS cess_rate numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_tax_mode text NOT NULL DEFAULT 'inclusive',
  ADD COLUMN IF NOT EXISTS uqc_code text NOT NULL DEFAULT 'NOS';

ALTER TABLE public.product_variants
  DROP CONSTRAINT IF EXISTS product_variants_hsn_code_check,
  DROP CONSTRAINT IF EXISTS product_variants_gst_rate_check,
  DROP CONSTRAINT IF EXISTS product_variants_cess_rate_check,
  DROP CONSTRAINT IF EXISTS product_variants_price_tax_mode_check,
  DROP CONSTRAINT IF EXISTS product_variants_uqc_code_check;

ALTER TABLE public.product_variants
  ADD CONSTRAINT product_variants_hsn_code_check
    CHECK (hsn_code IS NULL OR hsn_code ~ '^[0-9]{4}([0-9]{2})?([0-9]{2})?$'),
  ADD CONSTRAINT product_variants_gst_rate_check
    CHECK (gst_rate IS NULL OR (gst_rate >= 0 AND gst_rate <= 100)),
  ADD CONSTRAINT product_variants_cess_rate_check
    CHECK (cess_rate >= 0 AND cess_rate <= 100),
  ADD CONSTRAINT product_variants_price_tax_mode_check
    CHECK (price_tax_mode IN ('inclusive','exclusive')),
  ADD CONSTRAINT product_variants_uqc_code_check
    CHECK (uqc_code ~ '^[A-Z]{2,5}$');

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS billing_address jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS buyer_gstin text,
  ADD COLUMN IF NOT EXISTS place_of_supply_state_code text,
  ADD COLUMN IF NOT EXISTS taxable_value_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cess_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_total_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS tax_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN IF NOT EXISTS tax_engine_version text;

ALTER TABLE public.orders
  DROP CONSTRAINT IF EXISTS orders_total_math_check,
  DROP CONSTRAINT IF EXISTS orders_buyer_gstin_check,
  DROP CONSTRAINT IF EXISTS orders_place_of_supply_state_code_check,
  DROP CONSTRAINT IF EXISTS orders_tax_amounts_check;

ALTER TABLE public.orders
  ADD CONSTRAINT orders_total_math_check
    CHECK (discount_paise <= subtotal_paise
      AND total_paise = subtotal_paise - discount_paise + shipping_paise + tax_total_paise),
  ADD CONSTRAINT orders_buyer_gstin_check
    CHECK (buyer_gstin IS NULL OR buyer_gstin ~ '^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$'),
  ADD CONSTRAINT orders_place_of_supply_state_code_check
    CHECK (place_of_supply_state_code IS NULL OR place_of_supply_state_code ~ '^(0[1-9]|[12][0-9]|3[0-8]|97)$'),
  ADD CONSTRAINT orders_tax_amounts_check
    CHECK (taxable_value_paise >= 0 AND cgst_paise >= 0 AND sgst_paise >= 0
      AND igst_paise >= 0 AND cess_paise >= 0 AND tax_total_paise = cgst_paise + sgst_paise + igst_paise + cess_paise);

ALTER TABLE public.order_items
  ADD COLUMN IF NOT EXISTS hsn_code_snapshot text,
  ADD COLUMN IF NOT EXISTS gst_rate_snapshot numeric(5,2),
  ADD COLUMN IF NOT EXISTS cess_rate_snapshot numeric(5,2) NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS price_tax_mode_snapshot text NOT NULL DEFAULT 'inclusive',
  ADD COLUMN IF NOT EXISTS uqc_code_snapshot text NOT NULL DEFAULT 'NOS',
  ADD COLUMN IF NOT EXISTS taxable_value_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cgst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS sgst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS igst_paise bigint NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cess_paise bigint NOT NULL DEFAULT 0;

ALTER TABLE public.order_items
  DROP CONSTRAINT IF EXISTS order_items_hsn_code_snapshot_check,
  DROP CONSTRAINT IF EXISTS order_items_gst_rate_snapshot_check,
  DROP CONSTRAINT IF EXISTS order_items_cess_rate_snapshot_check,
  DROP CONSTRAINT IF EXISTS order_items_price_tax_mode_snapshot_check,
  DROP CONSTRAINT IF EXISTS order_items_uqc_code_snapshot_check,
  DROP CONSTRAINT IF EXISTS order_items_tax_amounts_check;

ALTER TABLE public.order_items
  ADD CONSTRAINT order_items_hsn_code_snapshot_check
    CHECK (hsn_code_snapshot IS NULL OR hsn_code_snapshot ~ '^[0-9]{4}([0-9]{2})?([0-9]{2})?$'),
  ADD CONSTRAINT order_items_gst_rate_snapshot_check
    CHECK (gst_rate_snapshot IS NULL OR (gst_rate_snapshot >= 0 AND gst_rate_snapshot <= 100)),
  ADD CONSTRAINT order_items_cess_rate_snapshot_check
    CHECK (cess_rate_snapshot >= 0 AND cess_rate_snapshot <= 100),
  ADD CONSTRAINT order_items_price_tax_mode_snapshot_check
    CHECK (price_tax_mode_snapshot IN ('inclusive','exclusive')),
  ADD CONSTRAINT order_items_uqc_code_snapshot_check
    CHECK (uqc_code_snapshot ~ '^[A-Z]{2,5}$'),
  ADD CONSTRAINT order_items_tax_amounts_check
    CHECK (taxable_value_paise >= 0 AND cgst_paise >= 0 AND sgst_paise >= 0
      AND igst_paise >= 0 AND cess_paise >= 0);

ALTER TABLE public.invoice_documents
  DROP CONSTRAINT IF EXISTS invoice_documents_document_type_check,
  DROP CONSTRAINT IF EXISTS invoice_documents_gst_tax_invoice_number_check;

ALTER TABLE public.invoice_documents
  ADD CONSTRAINT invoice_documents_document_type_check
    CHECK (document_type IN ('payment_receipt','tax_invoice','bill_of_supply')),
  ADD CONSTRAINT invoice_documents_gst_tax_invoice_number_check
    CHECK (document_type <> 'tax_invoice' OR length(invoice_number) <= 16);

CREATE INDEX IF NOT EXISTS product_variants_hsn_code_idx
  ON public.product_variants(hsn_code) WHERE hsn_code IS NOT NULL;
CREATE INDEX IF NOT EXISTS orders_buyer_gstin_idx
  ON public.orders(buyer_gstin) WHERE buyer_gstin IS NOT NULL;

COMMENT ON COLUMN public.invoice_settings.document_type IS
  'payment_receipt remains the safe default; tax_invoice requires Regular GST registration and verified seller/tax setup; bill_of_supply is for Composition Scheme.';
COMMENT ON COLUMN public.invoice_settings.e_invoice_required IS
  'Eligibility confirmation only. IRN/IRP generation is not implemented by this migration; do not enable until a compliant IRP integration is deployed.';
COMMENT ON COLUMN public.product_variants.gst_rate IS
  'Owner/CA-confirmed GST rate percentage. NULL means unclassified and blocks GST Tax Invoice checkout.';
COMMENT ON COLUMN public.product_variants.price_tax_mode IS
  'inclusive: entered catalogue price already includes GST; exclusive: GST is added at checkout.';
COMMIT;
