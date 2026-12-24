-- Phase 6: invoice / payment-receipt automation.
-- The first enabled document type is a non-GST payment receipt. Tax invoices are
-- intentionally not emitted until the seller's tax registration and item tax
-- classifications are approved and implemented as a separate legal decision.

CREATE SEQUENCE IF NOT EXISTS public.invoice_document_number_seq;
REVOKE ALL ON SEQUENCE public.invoice_document_number_seq FROM PUBLIC, anon, authenticated;

CREATE TABLE public.invoice_settings (
  singleton_key boolean PRIMARY KEY DEFAULT true CHECK (singleton_key),
  document_type text NOT NULL DEFAULT 'payment_receipt'
    CHECK (document_type = 'payment_receipt'),
  seller_legal_name text NOT NULL DEFAULT '',
  seller_address text NOT NULL DEFAULT '',
  seller_email text,
  seller_phone text,
  invoice_prefix text NOT NULL DEFAULT '',
  auto_issue_enabled boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoice_settings_enable_requires_identity CHECK (
    NOT auto_issue_enabled OR (
      length(btrim(seller_legal_name)) >= 2
      AND length(btrim(seller_address)) >= 5
      AND length(btrim(invoice_prefix)) BETWEEN 2 AND 12
    )
  )
);

CREATE TABLE public.invoice_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  invoice_number text NOT NULL UNIQUE,
  document_type text NOT NULL CHECK (document_type = 'payment_receipt'),
  status text NOT NULL DEFAULT 'pending_pdf'
    CHECK (status IN ('pending_pdf', 'issued', 'failed')),
  seller_snapshot jsonb NOT NULL,
  buyer_snapshot jsonb NOT NULL,
  items_snapshot jsonb NOT NULL,
  totals_snapshot jsonb NOT NULL,
  issued_at timestamptz NOT NULL,
  pdf_storage_path text,
  pdf_sha256 text CHECK (pdf_sha256 IS NULL OR pdf_sha256 ~ '^[0-9a-f]{64}$'),
  generated_at timestamptz,
  generation_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT invoice_documents_issued_requires_pdf CHECK (
    status <> 'issued' OR (
      pdf_storage_path IS NOT NULL
      AND pdf_sha256 IS NOT NULL
      AND generated_at IS NOT NULL
    )
  )
);

CREATE INDEX invoice_documents_created_at_idx
  ON public.invoice_documents(created_at DESC);
CREATE INDEX invoice_documents_status_idx
  ON public.invoice_documents(status, created_at DESC);

ALTER TABLE public.invoice_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.invoice_documents ENABLE ROW LEVEL SECURITY;

REVOKE ALL ON public.invoice_settings, public.invoice_documents FROM PUBLIC, anon, authenticated;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.invoice_settings TO authenticated;
GRANT SELECT, UPDATE ON public.invoice_documents TO authenticated;
GRANT ALL ON public.invoice_settings, public.invoice_documents TO service_role;

CREATE POLICY invoice_settings_admin_manage ON public.invoice_settings
  FOR ALL TO authenticated
  USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));

CREATE POLICY invoice_documents_admin_read ON public.invoice_documents
  FOR SELECT TO authenticated
  USING ((SELECT private.is_store_admin()));

CREATE POLICY invoice_documents_admin_update ON public.invoice_documents
  FOR UPDATE TO authenticated
  USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));

GRANT USAGE ON SCHEMA private TO authenticated, service_role;

CREATE OR REPLACE FUNCTION private.queue_invoice_for_paid_order(p_order_id uuid)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_settings public.invoice_settings%ROWTYPE;
  v_invoice_id uuid;
  v_invoice_number text;
  v_items jsonb;
  v_sequence bigint;
  v_document_date timestamptz := now();
BEGIN
  SELECT * INTO v_order
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;

  IF NOT FOUND OR v_order.order_status <> 'paid' OR v_order.payment_status <> 'verified' THEN
    RETURN NULL;
  END IF;

  SELECT * INTO v_settings
  FROM public.invoice_settings
  WHERE singleton_key = true;

  IF NOT FOUND OR NOT v_settings.auto_issue_enabled
    OR length(btrim(v_settings.seller_legal_name)) < 2
    OR length(btrim(v_settings.seller_address)) < 5
    OR length(btrim(v_settings.invoice_prefix)) NOT BETWEEN 2 AND 12 THEN
    RETURN NULL;
  END IF;

  SELECT id INTO v_invoice_id
  FROM public.invoice_documents
  WHERE order_id = p_order_id;

  IF v_invoice_id IS NOT NULL THEN
    RETURN v_invoice_id;
  END IF;

  SELECT coalesce(
    jsonb_agg(
      jsonb_build_object(
        'product_name', oi.product_name_snapshot,
        'variant_label', oi.variant_label_snapshot,
        'sku', oi.sku_snapshot,
        'colour', oi.colour_snapshot,
        'design', oi.design_snapshot,
        'unit_price_paise', oi.unit_price_paise,
        'quantity', oi.quantity,
        'line_total_paise', oi.line_total_paise
      ) ORDER BY oi.created_at, oi.id
    ),
    '[]'::jsonb
  ) INTO v_items
  FROM public.order_items oi
  WHERE oi.order_id = p_order_id;

  IF jsonb_array_length(v_items) = 0 THEN
    RETURN NULL;
  END IF;

  v_sequence := nextval('public.invoice_document_number_seq');
  v_invoice_number :=
    upper(btrim(v_settings.invoice_prefix)) || '-' ||
    to_char(v_document_date AT TIME ZONE 'Asia/Kolkata', 'YYYY') || '-' ||
    lpad(v_sequence::text, 6, '0');

  INSERT INTO public.invoice_documents (
    order_id, invoice_number, document_type, status,
    seller_snapshot, buyer_snapshot, items_snapshot, totals_snapshot, issued_at
  ) VALUES (
    p_order_id,
    v_invoice_number,
    'payment_receipt',
    'pending_pdf',
    jsonb_build_object(
      'legal_name', v_settings.seller_legal_name,
      'address', v_settings.seller_address,
      'email', nullif(v_settings.seller_email, ''),
      'phone', nullif(v_settings.seller_phone, ''),
      'document_type', v_settings.document_type
    ),
    jsonb_build_object(
      'name', v_order.customer_name,
      'phone', v_order.customer_phone,
      'email', v_order.customer_email,
      'address', v_order.shipping_address,
      'pincode', v_order.shipping_pincode
    ),
    v_items,
    jsonb_build_object(
      'subtotal_paise', v_order.subtotal_paise,
      'discount_paise', v_order.discount_paise,
      'shipping_paise', v_order.shipping_paise,
      'total_paise', v_order.total_paise,
      'currency', v_order.currency
    ),
    v_document_date
  )
  ON CONFLICT (order_id) DO NOTHING
  RETURNING id INTO v_invoice_id;

  IF v_invoice_id IS NULL THEN
    SELECT id INTO v_invoice_id
    FROM public.invoice_documents
    WHERE order_id = p_order_id;
  END IF;

  RETURN v_invoice_id;
END;
$function$;

REVOKE ALL ON FUNCTION private.queue_invoice_for_paid_order(uuid) FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION private.queue_invoice_when_order_paid()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
BEGIN
  IF NEW.order_status = 'paid'
    AND NEW.payment_status = 'verified'
    AND (OLD.order_status IS DISTINCT FROM NEW.order_status
      OR OLD.payment_status IS DISTINCT FROM NEW.payment_status) THEN
    PERFORM private.queue_invoice_for_paid_order(NEW.id);
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.queue_invoice_when_order_paid() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS invoice_queue_after_verified_payment ON public.orders;
CREATE TRIGGER invoice_queue_after_verified_payment
AFTER UPDATE OF order_status, payment_status ON public.orders
FOR EACH ROW
EXECUTE FUNCTION private.queue_invoice_when_order_paid();

CREATE OR REPLACE FUNCTION public.admin_issue_invoice(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_invoice_id uuid;
  v_order public.orders%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL OR NOT (SELECT private.is_store_admin()) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id = p_order_id;
  IF NOT FOUND THEN
    RETURN jsonb_build_object('status', 'blocked', 'reason', 'order_not_found');
  END IF;
  IF v_order.order_status <> 'paid' OR v_order.payment_status <> 'verified' THEN
    RETURN jsonb_build_object('status', 'blocked', 'reason', 'payment_not_verified');
  END IF;

  v_invoice_id := private.queue_invoice_for_paid_order(p_order_id);
  IF v_invoice_id IS NULL THEN
    RETURN jsonb_build_object('status', 'blocked', 'reason', 'invoice_configuration_incomplete');
  END IF;

  RETURN jsonb_build_object('status', 'queued', 'invoice_id', v_invoice_id);
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_issue_invoice(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_issue_invoice(uuid) TO authenticated;

CREATE OR REPLACE FUNCTION public.get_invoice_status_by_tracking_token(p_tracking_token_hash text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT CASE WHEN o.id IS NULL THEN NULL ELSE jsonb_build_object(
    'order_number', o.order_number,
    'order_status', o.order_status,
    'payment_status', o.payment_status,
    'invoice', CASE WHEN i.id IS NULL THEN NULL ELSE jsonb_build_object(
      'invoice_number', i.invoice_number,
      'document_type', i.document_type,
      'status', i.status,
      'issued_at', i.issued_at
    ) END
  ) END
  FROM public.orders o
  LEFT JOIN public.invoice_documents i ON i.order_id = o.id
  WHERE o.public_tracking_token_hash = p_tracking_token_hash
    AND o.public_tracking_token_revoked_at IS NULL
    AND o.public_tracking_token_expires_at > now()
    AND p_tracking_token_hash ~ '^[0-9a-f]{64}$';
$function$;

REVOKE ALL ON FUNCTION public.get_invoice_status_by_tracking_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_invoice_status_by_tracking_token(text) TO service_role;

CREATE OR REPLACE FUNCTION public.get_invoice_download_by_tracking_token(p_tracking_token_hash text)
RETURNS jsonb
LANGUAGE sql
SECURITY DEFINER
SET search_path = ''
AS $function$
  SELECT CASE WHEN i.id IS NULL THEN NULL ELSE jsonb_build_object(
    'invoice_number', i.invoice_number,
    'pdf_storage_path', i.pdf_storage_path
  ) END
  FROM public.orders o
  JOIN public.invoice_documents i ON i.order_id = o.id
  WHERE o.public_tracking_token_hash = p_tracking_token_hash
    AND o.public_tracking_token_revoked_at IS NULL
    AND o.public_tracking_token_expires_at > now()
    AND i.status = 'issued'
    AND i.pdf_storage_path IS NOT NULL
    AND p_tracking_token_hash ~ '^[0-9a-f]{64}$';
$function$;

REVOKE ALL ON FUNCTION public.get_invoice_download_by_tracking_token(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_invoice_download_by_tracking_token(text) TO service_role;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('invoice-documents', 'invoice-documents', false, 5242880, ARRAY['application/pdf']::text[])
ON CONFLICT (id) DO UPDATE SET
  name = EXCLUDED.name,
  public = false,
  file_size_limit = EXCLUDED.file_size_limit,
  allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS invoice_documents_storage_admin_read ON storage.objects;
CREATE POLICY invoice_documents_storage_admin_read ON storage.objects
  FOR SELECT TO authenticated
  USING (bucket_id = 'invoice-documents' AND (SELECT private.is_store_admin()));

DROP POLICY IF EXISTS invoice_documents_storage_admin_insert ON storage.objects;
CREATE POLICY invoice_documents_storage_admin_insert ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'invoice-documents' AND (SELECT private.is_store_admin()));

DROP POLICY IF EXISTS invoice_documents_storage_admin_update ON storage.objects;
CREATE POLICY invoice_documents_storage_admin_update ON storage.objects
  FOR UPDATE TO authenticated
  USING (bucket_id = 'invoice-documents' AND (SELECT private.is_store_admin()))
  WITH CHECK (bucket_id = 'invoice-documents' AND (SELECT private.is_store_admin()));

DROP POLICY IF EXISTS invoice_documents_storage_admin_delete ON storage.objects;
CREATE POLICY invoice_documents_storage_admin_delete ON storage.objects
  FOR DELETE TO authenticated
  USING (bucket_id = 'invoice-documents' AND (SELECT private.is_store_admin()));
