INSERT INTO public.store_categories
  (slug,title,description,menu_description,category_kind,classification_note,sort_order,is_active)
VALUES
  ('black-vibes','Black Vibes','A darker mood, made to go with your everyday.','Black designs only','products',NULL,10,true),
  ('double-take','Double Take','Two-tone directions with a little contrast.','Dual-colour designs','products',NULL,20,true),
  ('beige-mood','Beige Mood','Soft neutrals for a quieter kind of statement.','Beige and off-white designs','products','Exact shade mapping remains subject to owner approval.',30,true),
  ('vibe-it-your-way','Vibe It Your Way','A space for ideas that feel personal.','Customisation','customisation','Customisation options, pricing and approvals are not active.',40,true)
ON CONFLICT (slug) DO NOTHING;

CREATE OR REPLACE FUNCTION private.touch_updated_at()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $function$ BEGIN NEW.updated_at := now(); RETURN NEW; END; $function$;
REVOKE ALL ON FUNCTION private.touch_updated_at() FROM PUBLIC,anon,authenticated;

DO $triggers$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['store_categories','store_products','product_variants','orders','payments','shipments','store_settings'] LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS set_updated_at ON public.%I',t);
    EXECUTE format('CREATE TRIGGER set_updated_at BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION private.touch_updated_at()',t);
  END LOOP;
END;
$triggers$;

INSERT INTO storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
VALUES
 ('product-media','product-media',true,10485760,ARRAY['image/jpeg','image/png','image/webp']),
 ('payment-proofs','payment-proofs',false,5242880,ARRAY['image/jpeg','image/png','image/webp','application/pdf']),
 ('store-private','store-private',false,10485760,ARRAY['image/jpeg','image/png','image/webp','application/pdf'])
ON CONFLICT(id) DO UPDATE SET public=EXCLUDED.public,file_size_limit=EXCLUDED.file_size_limit,allowed_mime_types=EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS avelia_product_media_public_read ON storage.objects;
CREATE POLICY avelia_product_media_public_read ON storage.objects FOR SELECT TO anon,authenticated USING(bucket_id='product-media');
DROP POLICY IF EXISTS avelia_product_media_admin_insert ON storage.objects;
CREATE POLICY avelia_product_media_admin_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='product-media' AND (SELECT private.is_store_admin()));
DROP POLICY IF EXISTS avelia_product_media_admin_update ON storage.objects;
CREATE POLICY avelia_product_media_admin_update ON storage.objects FOR UPDATE TO authenticated
 USING(bucket_id='product-media' AND (SELECT private.is_store_admin()))
 WITH CHECK(bucket_id='product-media' AND (SELECT private.is_store_admin()));
DROP POLICY IF EXISTS avelia_product_media_admin_delete ON storage.objects;
CREATE POLICY avelia_product_media_admin_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='product-media' AND (SELECT private.is_store_admin()));

DROP POLICY IF EXISTS avelia_payment_proofs_admin_read ON storage.objects;
CREATE POLICY avelia_payment_proofs_admin_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='payment-proofs' AND (SELECT private.is_store_admin()));
DROP POLICY IF EXISTS avelia_store_private_admin_read ON storage.objects;
CREATE POLICY avelia_store_private_admin_read ON storage.objects FOR SELECT TO authenticated USING(bucket_id='store-private' AND (SELECT private.is_store_admin()));
DROP POLICY IF EXISTS avelia_store_private_admin_insert ON storage.objects;
CREATE POLICY avelia_store_private_admin_insert ON storage.objects FOR INSERT TO authenticated WITH CHECK(bucket_id='store-private' AND (SELECT private.is_store_admin()));
DROP POLICY IF EXISTS avelia_store_private_admin_update ON storage.objects;
CREATE POLICY avelia_store_private_admin_update ON storage.objects FOR UPDATE TO authenticated
 USING(bucket_id='store-private' AND (SELECT private.is_store_admin()))
 WITH CHECK(bucket_id='store-private' AND (SELECT private.is_store_admin()));
DROP POLICY IF EXISTS avelia_store_private_admin_delete ON storage.objects;
CREATE POLICY avelia_store_private_admin_delete ON storage.objects FOR DELETE TO authenticated USING(bucket_id='store-private' AND (SELECT private.is_store_admin()));

CREATE OR REPLACE FUNCTION public.admin_adjust_inventory(p_variant_id uuid,p_quantity_delta integer,p_reason text)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid:=auth.uid(); v_before integer; v_after integer; v_reason text:=btrim(coalesce(p_reason,''));
BEGIN
 IF v_actor IS NULL OR NOT (SELECT private.is_store_admin()) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 IF p_quantity_delta IS NULL OR p_quantity_delta=0 OR length(v_reason)<3 OR length(v_reason)>240 THEN RAISE EXCEPTION 'INVALID_ADJUSTMENT' USING ERRCODE='22023'; END IF;
 SELECT inventory_quantity INTO v_before FROM public.product_variants WHERE id=p_variant_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'VARIANT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 v_after:=v_before+p_quantity_delta;
 IF v_after<0 THEN RAISE EXCEPTION 'INVALID_STOCK_BALANCE' USING ERRCODE='22003'; END IF;
 UPDATE public.product_variants SET inventory_quantity=v_after WHERE id=p_variant_id;
 INSERT INTO public.inventory_movements(variant_id,quantity_delta,quantity_before,quantity_after,reason,actor_user_id)
 VALUES(p_variant_id,p_quantity_delta,v_before,v_after,v_reason,v_actor);
 INSERT INTO public.admin_audit_log(actor_user_id,action,entity_type,entity_id,details)
 VALUES(v_actor,'inventory.adjusted','product_variant',p_variant_id::text,jsonb_build_object('delta',p_quantity_delta,'before',v_before,'after',v_after,'reason',v_reason));
 RETURN jsonb_build_object('variant_id',p_variant_id,'quantity_before',v_before,'quantity_after',v_after);
END; $function$;
REVOKE ALL ON FUNCTION public.admin_adjust_inventory(uuid,integer,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_inventory(uuid,integer,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_transition_order(p_order_id uuid,p_next_status text,p_note text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid:=auth.uid(); v_current text; v_allowed boolean:=false;
BEGIN
 IF v_actor IS NULL OR NOT (SELECT private.is_store_admin()) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT order_status INTO v_current FROM public.orders WHERE id=p_order_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'ORDER_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 v_allowed:=CASE v_current
  WHEN 'pending_payment' THEN p_next_status='cancelled'
  WHEN 'paid' THEN p_next_status IN ('processing','refund_pending')
  WHEN 'processing' THEN p_next_status IN ('shipped','cancelled','refund_pending')
  WHEN 'shipped' THEN p_next_status IN ('delivered','refund_pending')
  WHEN 'delivered' THEN p_next_status='refund_pending'
  WHEN 'refund_pending' THEN p_next_status='refunded'
  ELSE false END;
 IF NOT v_allowed THEN RAISE EXCEPTION 'INVALID_ORDER_TRANSITION' USING ERRCODE='22023'; END IF;
 UPDATE public.orders SET order_status=p_next_status WHERE id=p_order_id;
 INSERT INTO public.admin_audit_log(actor_user_id,action,entity_type,entity_id,details)
 VALUES(v_actor,'order.status_changed','order',p_order_id::text,jsonb_build_object('from',v_current,'to',p_next_status,'note',left(coalesce(p_note,''),240)));
 RETURN jsonb_build_object('order_id',p_order_id,'from',v_current,'to',p_next_status);
END; $function$;
REVOKE ALL ON FUNCTION public.admin_transition_order(uuid,text,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_transition_order(uuid,text,text) TO authenticated;

CREATE OR REPLACE FUNCTION public.admin_review_payment(p_payment_id uuid,p_approved boolean,p_reason text DEFAULT '')
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = ''
AS $function$
DECLARE v_actor uuid:=auth.uid(); v_order_id uuid; v_status text;
BEGIN
 IF v_actor IS NULL OR NOT (SELECT private.is_store_admin()) THEN RAISE EXCEPTION 'FORBIDDEN' USING ERRCODE='42501'; END IF;
 SELECT order_id,payment_status INTO v_order_id,v_status FROM public.payments WHERE id=p_payment_id FOR UPDATE;
 IF NOT FOUND THEN RAISE EXCEPTION 'PAYMENT_NOT_FOUND' USING ERRCODE='P0002'; END IF;
 IF v_status<>'submitted' THEN RAISE EXCEPTION 'PAYMENT_NOT_SUBMITTED' USING ERRCODE='22023'; END IF;
 UPDATE public.payments SET payment_status=CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END,
   verified_by=CASE WHEN p_approved THEN v_actor ELSE NULL END,
   verified_at=CASE WHEN p_approved THEN now() ELSE NULL END WHERE id=p_payment_id;
 UPDATE public.orders SET payment_status=CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END,
   order_status=CASE WHEN p_approved THEN 'paid' ELSE 'pending_payment' END WHERE id=v_order_id;
 INSERT INTO public.admin_audit_log(actor_user_id,action,entity_type,entity_id,details)
 VALUES(v_actor,CASE WHEN p_approved THEN 'payment.verified' ELSE 'payment.rejected' END,'payment',p_payment_id::text,
   jsonb_build_object('order_id',v_order_id,'reason',left(coalesce(p_reason,''),240)));
 RETURN jsonb_build_object('payment_id',p_payment_id,'order_id',v_order_id,'payment_status',CASE WHEN p_approved THEN 'verified' ELSE 'rejected' END);
END; $function$;
REVOKE ALL ON FUNCTION public.admin_review_payment(uuid,boolean,text) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION public.admin_review_payment(uuid,boolean,text) TO authenticated;

