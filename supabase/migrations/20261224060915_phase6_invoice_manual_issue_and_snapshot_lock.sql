-- Phase 6 hardening: manual issue is independent of the automatic trigger;
-- immutable invoice snapshots are read-only for authenticated admins.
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

  IF NOT FOUND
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
    p_order_id, v_invoice_number, 'payment_receipt', 'pending_pdf',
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
DECLARE
  v_auto_issue boolean := false;
BEGIN
  IF NEW.order_status = 'paid'
    AND NEW.payment_status = 'verified'
    AND (OLD.order_status IS DISTINCT FROM NEW.order_status
      OR OLD.payment_status IS DISTINCT FROM NEW.payment_status) THEN
    SELECT coalesce(auto_issue_enabled, false)
    INTO v_auto_issue
    FROM public.invoice_settings
    WHERE singleton_key = true;

    IF v_auto_issue THEN
      PERFORM private.queue_invoice_for_paid_order(NEW.id);
    END IF;
  END IF;
  RETURN NEW;
END;
$function$;

REVOKE ALL ON FUNCTION private.queue_invoice_when_order_paid() FROM PUBLIC, anon, authenticated;

REVOKE INSERT, UPDATE, DELETE ON public.invoice_documents FROM authenticated;
GRANT SELECT ON public.invoice_documents TO authenticated;
DROP POLICY IF EXISTS invoice_documents_admin_update ON public.invoice_documents;
