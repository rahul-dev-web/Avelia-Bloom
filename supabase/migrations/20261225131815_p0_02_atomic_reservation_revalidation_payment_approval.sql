-- P0-02 initial rollout. The immediately following migration contains the corrected final function body.
-- P0-02: atomically revalidate inventory when a payment is approved.
-- Variant row locks serialize checkout reservations and payment consumption.
CREATE OR REPLACE FUNCTION public.admin_review_payment(
  p_payment_id uuid, p_approved boolean, p_reason text DEFAULT ''
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = ''
AS $function$
DECLARE
  v_actor uuid := auth.uid();
  v_order_id uuid;
  v_status text;
  v_order_status text;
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
  v_now timestamptz := clock_timestamp();
BEGIN
  IF v_actor IS NULL OR NOT (SELECT private.is_store_admin()) THEN
    RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE = '42501';
  END IF;

  SELECT order_id, payment_status INTO v_order_id, v_status
  FROM public.payments WHERE id = p_payment_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PAYMENT_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;

  SELECT order_status INTO v_order_status
  FROM public.orders WHERE id = v_order_id FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'PAYMENT_ORDER_NOT_FOUND' USING ERRCODE = 'P0002'; END IF;

  IF v_status <> 'submitted' OR v_order_status <> 'pending_payment' THEN
    RAISE EXCEPTION 'PAYMENT_NOT_SUBMITTED' USING ERRCODE = '22023';
  END IF;

  IF p_approved THEN
    FOR v_item IN
      SELECT oi.variant_id, sum(oi.quantity)::integer AS required_quantity
      FROM public.order_items oi
      WHERE oi.order_id = v_order_id
      GROUP BY oi.variant_id
      ORDER BY oi.variant_id
    LOOP
      IF v_item.variant_id IS NULL THEN
        RAISE EXCEPTION 'ORDER_ITEM_VARIANT_MISSING' USING ERRCODE = 'P0001';
      END IF;

      SELECT * INTO v_variant FROM public.product_variants
      WHERE id = v_item.variant_id FOR UPDATE;
      IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_ITEM_VARIANT_MISSING' USING ERRCODE = 'P0001'; END IF;

      SELECT * INTO v_existing FROM public.inventory_reservations
      WHERE order_id = v_order_id AND variant_id = v_item.variant_id FOR UPDATE;
      v_has_reservation := FOUND;

      IF v_variant.inventory_mode = 'tracked' OR v_has_reservation THEN
        v_required := v_item.required_quantity;
        IF v_has_reservation AND v_existing.quantity <> v_required THEN
          RAISE EXCEPTION 'RESERVATION_QUANTITY_MISMATCH' USING ERRCODE = 'P0001';
        END IF;

        SELECT coalesce(sum(quantity), 0)::integer INTO v_all_reserved
        FROM public.inventory_reservations
        WHERE variant_id = v_item.variant_id
          AND reservation_status = 'reserved' AND expires_at > v_now;

        SELECT coalesce(sum(quantity), 0)::integer INTO v_own_reserved
        FROM public.inventory_reservations
        WHERE order_id = v_order_id AND variant_id = v_item.variant_id
          AND reservation_status = 'reserved' AND expires_at > v_now;

        v_available := v_variant.inventory_quantity - v_all_reserved + v_own_reserved;
        IF v_available < v_required THEN
          RAISE EXCEPTION 'PAYMENT_STOCK_UNAVAILABLE'
            USING ERRCODE = 'P0001',
            DETAIL = 'Payment cannot be approved: inventory is no longer available. Reconcile received funds and arrange refund or an owner-approved exception.';
        END IF;

        v_before := v_variant.inventory_quantity;
        v_after := v_before - v_required;
        UPDATE public.product_variants
        SET inventory_quantity = v_after, updated_at = v_now
        WHERE id = v_item.variant_id;

        INSERT INTO public.inventory_movements(
          variant_id, quantity_delta, quantity_before, quantity_after, reason, actor_user_id
        ) VALUES (
          v_item.variant_id, -v_required, v_before, v_after,
          'Order payment verified: ' || v_order_id::text, v_actor
        );

        IF v_has_reservation THEN
          UPDATE public.inventory_reservations
          SET reservation_status = 'consumed', consumed_at = v_now,
              released_at = NULL, updated_at = v_now
          WHERE order_id = v_order_id AND variant_id = v_item.variant_id;
        ELSE
          INSERT INTO public.inventory_reservations(
            order_id, variant_id, quantity, reservation_status, expires_at, consumed_at, updated_at
          ) VALUES (
            v_order_id, v_item.variant_id, v_required, 'consumed', v_now, v_now, v_now
          );
        END IF;
      END IF;
    END LOOP;
  ELSE
    UPDATE public.inventory_reservations
    SET reservation_status = 'released', released_at = v_now, updated_at = v_now
    WHERE order_id = v_order_id AND reservation_status = 'reserved';
  END IF;

  UPDATE public.payments
  SET payment_status = CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END,
      verified_by = CASE WHEN p_approved THEN v_actor ELSE NULL END,
      verified_at = CASE WHEN p_approved THEN v_now ELSE NULL END,
      updated_at = v_now
  WHERE id = p_payment_id;

  UPDATE public.orders
  SET payment_status = CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END,
      order_status = CASE WHEN p_approved THEN 'paid' ELSE 'pending_payment' END,
      updated_at = v_now
  WHERE id = v_order_id;

  INSERT INTO public.admin_audit_log(actor_user_id, action, entity_type, entity_id, details)
  VALUES (
    v_actor, CASE WHEN p_approved THEN 'payment.verified' ELSE 'payment.rejected' END,
    'payment', p_payment_id::text,
    jsonb_build_object('order_id', v_order_id, 'reason', left(coalesce(p_reason, ''), 240))
  );

  RETURN jsonb_build_object(
    'payment_id', p_payment_id, 'order_id', v_order_id,
    'payment_status', CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END,
    'order_status', CASE WHEN p_approved THEN 'paid' ELSE 'pending_payment' END
  );
END;
$function$;

REVOKE ALL ON FUNCTION public.admin_review_payment(uuid, boolean, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_review_payment(uuid, boolean, text) TO authenticated;
