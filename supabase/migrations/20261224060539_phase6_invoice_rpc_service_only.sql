-- Restrict invoice queue orchestration to the server's service-role client.
-- The Next.js server action first verifies the caller with requireStoreAdmin().
CREATE OR REPLACE FUNCTION public.admin_issue_invoice(p_order_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $function$
DECLARE
  v_invoice_id uuid;
  v_order public.orders%ROWTYPE;
BEGIN
  IF coalesce(auth.jwt() ->> 'role', '') <> 'service_role' THEN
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
REVOKE ALL ON FUNCTION public.admin_issue_invoice(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.admin_issue_invoice(uuid) TO service_role;
