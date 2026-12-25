BEGIN;
ALTER TABLE public.payments
  ADD COLUMN IF NOT EXISTS razorpay_order_id text,
  ADD COLUMN IF NOT EXISTS razorpay_payment_id text,
  ADD COLUMN IF NOT EXISTS razorpay_order_status text,
  ADD COLUMN IF NOT EXISTS razorpay_payment_status text,
  ADD COLUMN IF NOT EXISTS razorpay_mode text CHECK (razorpay_mode IS NULL OR razorpay_mode IN ('test','live')),
  ADD COLUMN IF NOT EXISTS razorpay_paid_at timestamptz,
  ADD COLUMN IF NOT EXISTS razorpay_last_checked_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS payments_razorpay_order_id_uidx ON public.payments(razorpay_order_id) WHERE razorpay_order_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS payments_razorpay_payment_id_uidx ON public.payments(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;
CREATE TABLE IF NOT EXISTS public.razorpay_gateway_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_key text NOT NULL UNIQUE CHECK (event_key ~ '^[0-9a-f]{64}$'),
  event_type text NOT NULL,
  razorpay_order_id text,
  razorpay_payment_id text,
  payment_status text,
  amount_paise bigint,
  currency text,
  payload_sha256 text CHECK (payload_sha256 IS NULL OR payload_sha256 ~ '^[0-9a-f]{64}$'),
  processing_result text NOT NULL DEFAULT 'received'
    CHECK (processing_result IN ('received','ignored','verified','duplicate_success','amount_mismatch','stock_unavailable','unknown_order')),
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz
);
CREATE INDEX IF NOT EXISTS razorpay_gateway_events_order_idx ON public.razorpay_gateway_events(razorpay_order_id,received_at DESC);
CREATE INDEX IF NOT EXISTS razorpay_gateway_events_payment_idx ON public.razorpay_gateway_events(razorpay_payment_id) WHERE razorpay_payment_id IS NOT NULL;
ALTER TABLE public.razorpay_gateway_events ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON TABLE public.razorpay_gateway_events FROM PUBLIC,anon,authenticated;
GRANT ALL ON TABLE public.razorpay_gateway_events TO service_role;
CREATE OR REPLACE FUNCTION public.confirm_razorpay_payment(p_razorpay_order_id text, p_razorpay_payment_id text, p_amount_paise bigint, p_currency text, p_gateway_status text, p_event_key text, p_event_type text, p_payload_sha256 text DEFAULT NULL::text)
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
  IF coalesce(p_razorpay_order_id,'') !~ '^order_[A-Za-z0-9]+$'
    OR coalesce(p_razorpay_payment_id,'') !~ '^pay_[A-Za-z0-9]+$'
    OR coalesce(p_currency,'') !~ '^[A-Z]{3}$'
    OR coalesce(p_gateway_status,'') NOT IN ('captured','authorized','failed')
    OR coalesce(p_event_key,'') !~ '^[0-9a-f]{64}$'
    OR coalesce(p_event_type,'') = ''
    OR length(p_event_type) > 120
    OR p_amount_paise IS NULL OR p_amount_paise < 0
    OR (p_payload_sha256 IS NOT NULL AND p_payload_sha256 !~ '^[0-9a-f]{64}$')
  THEN
    RAISE EXCEPTION 'INVALID_RAZORPAY_EVENT' USING ERRCODE = '22023';
  END IF;

  INSERT INTO public.razorpay_gateway_events(
    event_key,event_type,razorpay_order_id,razorpay_payment_id,payment_status,
    amount_paise,currency,payload_sha256,processing_result
  ) VALUES (
    p_event_key,left(p_event_type,120),p_razorpay_order_id,p_razorpay_payment_id,
    p_gateway_status,p_amount_paise,p_currency,p_payload_sha256,'received'
  )
  ON CONFLICT(event_key) DO NOTHING
  RETURNING id INTO v_event_id;

  IF v_event_id IS NULL THEN
    RETURN jsonb_build_object('ok',true,'result','duplicate_event');
  END IF;

  SELECT * INTO v_payment
  FROM public.payments
  WHERE razorpay_order_id=p_razorpay_order_id AND method='payment_gateway'
  FOR UPDATE;
  IF NOT FOUND THEN
    UPDATE public.razorpay_gateway_events
    SET processing_result='unknown_order',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',false,'result','unknown_order');
  END IF;

  SELECT * INTO v_order FROM public.orders WHERE id=v_payment.order_id FOR UPDATE;
  IF NOT FOUND THEN
    UPDATE public.razorpay_gateway_events
    SET processing_result='unknown_order',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',false,'result','unknown_order');
  END IF;

  IF p_gateway_status <> 'captured' THEN
    UPDATE public.payments
    SET razorpay_payment_status=p_gateway_status,razorpay_last_checked_at=v_now,updated_at=v_now
    WHERE id=v_payment.id;
    UPDATE public.razorpay_gateway_events
    SET processing_result='ignored',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',true,'result','not_success');
  END IF;

  IF p_amount_paise <> v_payment.amount_paise
    OR p_amount_paise <> v_order.total_paise
    OR p_currency <> v_order.currency
  THEN
    UPDATE public.payments
    SET gateway_review_required=true,
        gateway_review_reason='Razorpay success amount or currency does not match the stored order total.',
        razorpay_payment_status=p_gateway_status,
        razorpay_last_checked_at=v_now,
        updated_at=v_now
    WHERE id=v_payment.id;
    UPDATE public.razorpay_gateway_events
    SET processing_result='amount_mismatch',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',false,'result','amount_mismatch');
  END IF;

  -- A return-page status check can beat the asynchronous webhook. The same
  -- successful provider payment ID is an idempotent confirmation, not a second charge.
  IF v_payment.payment_status='verified'
    AND v_order.payment_status='verified'
    AND v_payment.razorpay_payment_id=p_razorpay_payment_id
  THEN
    UPDATE public.razorpay_gateway_events
    SET processing_result='duplicate_success',processed_at=v_now WHERE id=v_event_id;
    RETURN jsonb_build_object('ok',true,'result','duplicate_same_payment');
  END IF;

  IF v_order.payment_status='verified' OR v_order.order_status <> 'pending_payment'
    OR v_payment.payment_status <> 'pending'
  THEN
    UPDATE public.payments
    SET gateway_review_required=true,
        gateway_review_reason='A second Razorpay success with a different payment ID was received after the order had already left the pending-payment state.',
        razorpay_payment_status=p_gateway_status,
        razorpay_last_checked_at=v_now,
        updated_at=v_now
    WHERE id=v_payment.id;
    UPDATE public.razorpay_gateway_events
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
        v_problem := 'Razorpay received the payment, but available stock is insufficient. Refund or owner-approved stock reconciliation is required.';
        EXIT;
      END IF;
    END IF;
  END LOOP;

  IF v_problem IS NOT NULL THEN
    UPDATE public.payments
    SET gateway_review_required=true,gateway_review_reason=left(v_problem,500),
        razorpay_payment_status=p_gateway_status,razorpay_payment_id=p_razorpay_payment_id,
        razorpay_last_checked_at=v_now,updated_at=v_now
    WHERE id=v_payment.id;
    UPDATE public.razorpay_gateway_events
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
        'Razorpay payment verified for order '||v_order.order_number,NULL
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
      razorpay_payment_status='captured',
      razorpay_payment_id=p_razorpay_payment_id,
      razorpay_paid_at=v_now,
      razorpay_last_checked_at=v_now,
      gateway_review_required=false,
      gateway_review_reason=NULL,
      updated_at=v_now
  WHERE id=v_payment.id;

  UPDATE public.orders
  SET payment_status='verified',order_status='paid',updated_at=v_now
  WHERE id=v_order.id;

  UPDATE public.razorpay_gateway_events
  SET processing_result='verified',processed_at=v_now
  WHERE id=v_event_id;

  RETURN jsonb_build_object('ok',true,'result','verified','order_id',v_order.id);
END;
$function$;

REVOKE ALL ON FUNCTION public.confirm_razorpay_payment(text,text,bigint,text,text,text,text,text)
  FROM PUBLIC,anon,authenticated;
GRANT EXECUTE ON FUNCTION public.confirm_razorpay_payment(text,text,bigint,text,text,text,text,text)
  TO service_role;
COMMIT;
