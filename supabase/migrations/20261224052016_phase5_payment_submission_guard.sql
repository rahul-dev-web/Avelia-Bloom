CREATE OR REPLACE FUNCTION private.submit_payment_reference(p_tracking_token_hash text,p_customer_utr text)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE
  v_order public.orders%ROWTYPE;
  v_payment public.payments%ROWTYPE;
  v_scope text;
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
  -- A rejected payment has already released inventory reservations. Require a new
  -- checkout/order rather than accepting a second payment on an unreserved order.
  IF NOT FOUND OR v_payment.payment_status <> 'pending' THEN
    RAISE EXCEPTION 'PAYMENT_NOT_ACCEPTING_REFERENCE' USING ERRCODE='P0001';
  END IF;

  SELECT lower(btrim(upi_id)) INTO v_scope FROM public.upi_payment_profiles
  WHERE singleton_key=true AND is_enabled AND verified_by IS NOT NULL AND verified_at IS NOT NULL;
  IF NOT FOUND THEN RAISE EXCEPTION 'UPI_PROFILE_NOT_READY' USING ERRCODE='P0001'; END IF;

  UPDATE public.payments SET customer_utr=upper(btrim(p_customer_utr)),
    reference_scope=v_scope,payment_status='submitted',updated_at=now()
  WHERE id=v_payment.id;
  UPDATE public.orders SET payment_status='submitted' WHERE id=v_order.id;
  RETURN jsonb_build_object('order_number',v_order.order_number,'payment_status','submitted');
END;
$function$;
REVOKE ALL ON FUNCTION private.submit_payment_reference(text,text) FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION private.submit_payment_reference(text,text) TO service_role;

