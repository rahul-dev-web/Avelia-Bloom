
-- Phase 4/5 security hardening: admin RPCs run as caller and rely on RLS.
ALTER FUNCTION public.admin_adjust_inventory(uuid,integer,text) SECURITY INVOKER;
ALTER FUNCTION public.admin_transition_order(uuid,text,text) SECURITY INVOKER;
ALTER FUNCTION public.admin_review_payment(uuid,boolean,text) SECURITY INVOKER;

REVOKE EXECUTE ON FUNCTION public.admin_adjust_inventory(uuid,integer,text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_transition_order(uuid,text,text) FROM PUBLIC, anon;
REVOKE EXECUTE ON FUNCTION public.admin_review_payment(uuid,boolean,text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_adjust_inventory(uuid,integer,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_transition_order(uuid,text,text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.admin_review_payment(uuid,boolean,text) TO authenticated;

-- Admin-only configuration and reservation lifecycle.
DROP POLICY IF EXISTS inventory_reservations_admin_manage ON public.inventory_reservations;
CREATE POLICY inventory_reservations_admin_manage ON public.inventory_reservations
  FOR ALL TO authenticated
  USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));

DROP POLICY IF EXISTS shipping_rules_admin_manage ON public.shipping_serviceability_rules;
CREATE POLICY shipping_rules_admin_manage ON public.shipping_serviceability_rules
  FOR ALL TO authenticated
  USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));

DROP POLICY IF EXISTS upi_profiles_admin_manage ON public.upi_payment_profiles;
CREATE POLICY upi_profiles_admin_manage ON public.upi_payment_profiles
  FOR ALL TO authenticated
  USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));

-- Replace overlapping SELECT policies with one predicate per table.
DROP POLICY IF EXISTS store_categories_public_read ON public.store_categories;
DROP POLICY IF EXISTS store_categories_admin_manage ON public.store_categories;
CREATE POLICY store_categories_read ON public.store_categories
  FOR SELECT TO anon,authenticated
  USING (is_active OR (auth.uid() IS NOT NULL AND (SELECT private.is_store_admin())));
CREATE POLICY store_categories_admin_insert ON public.store_categories
  FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY store_categories_admin_update ON public.store_categories
  FOR UPDATE TO authenticated USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY store_categories_admin_delete ON public.store_categories
  FOR DELETE TO authenticated USING ((SELECT private.is_store_admin()));

DROP POLICY IF EXISTS store_products_public_read ON public.store_products;
DROP POLICY IF EXISTS store_products_admin_manage ON public.store_products;
CREATE POLICY store_products_read ON public.store_products
  FOR SELECT TO anon,authenticated
  USING (publication_status='active' OR (auth.uid() IS NOT NULL AND (SELECT private.is_store_admin())));
CREATE POLICY store_products_admin_insert ON public.store_products
  FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY store_products_admin_update ON public.store_products
  FOR UPDATE TO authenticated USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY store_products_admin_delete ON public.store_products
  FOR DELETE TO authenticated USING ((SELECT private.is_store_admin()));

DROP POLICY IF EXISTS product_variants_public_read ON public.product_variants;
DROP POLICY IF EXISTS product_variants_admin_manage ON public.product_variants;
CREATE POLICY product_variants_read ON public.product_variants
  FOR SELECT TO anon,authenticated
  USING (
    (is_active AND EXISTS (SELECT 1 FROM public.store_products p
      WHERE p.id=product_variants.product_id AND p.publication_status='active'))
    OR (auth.uid() IS NOT NULL AND (SELECT private.is_store_admin()))
  );
CREATE POLICY product_variants_admin_insert ON public.product_variants
  FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY product_variants_admin_update ON public.product_variants
  FOR UPDATE TO authenticated USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY product_variants_admin_delete ON public.product_variants
  FOR DELETE TO authenticated USING ((SELECT private.is_store_admin()));

DROP POLICY IF EXISTS product_media_public_read ON public.product_media;
DROP POLICY IF EXISTS product_media_admin_manage ON public.product_media;
CREATE POLICY product_media_read ON public.product_media
  FOR SELECT TO anon,authenticated
  USING (
    EXISTS (SELECT 1 FROM public.store_products p
      WHERE p.id=product_media.product_id AND p.publication_status='active')
    AND (product_media.variant_id IS NULL OR EXISTS (
      SELECT 1 FROM public.product_variants v
      WHERE v.id=product_media.variant_id AND v.product_id=product_media.product_id AND v.is_active
    ))
    OR (auth.uid() IS NOT NULL AND (SELECT private.is_store_admin()))
  );
CREATE POLICY product_media_admin_insert ON public.product_media
  FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY product_media_admin_update ON public.product_media
  FOR UPDATE TO authenticated USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY product_media_admin_delete ON public.product_media
  FOR DELETE TO authenticated USING ((SELECT private.is_store_admin()));

DROP POLICY IF EXISTS product_collections_public_read ON public.product_collections;
DROP POLICY IF EXISTS product_collections_admin_manage ON public.product_collections;
CREATE POLICY product_collections_read ON public.product_collections
  FOR SELECT TO anon,authenticated
  USING (
    (EXISTS (SELECT 1 FROM public.store_products p
      WHERE p.id=product_collections.product_id AND p.publication_status='active')
     AND EXISTS (SELECT 1 FROM public.store_categories c
      WHERE c.id=product_collections.category_id AND c.is_active))
    OR (auth.uid() IS NOT NULL AND (SELECT private.is_store_admin()))
  );
CREATE POLICY product_collections_admin_insert ON public.product_collections
  FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY product_collections_admin_update ON public.product_collections
  FOR UPDATE TO authenticated USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY product_collections_admin_delete ON public.product_collections
  FOR DELETE TO authenticated USING ((SELECT private.is_store_admin()));

DROP POLICY IF EXISTS store_settings_public_read ON public.store_settings;
DROP POLICY IF EXISTS store_settings_admin_manage ON public.store_settings;
CREATE POLICY store_settings_read ON public.store_settings
  FOR SELECT TO anon,authenticated
  USING (is_public OR (auth.uid() IS NOT NULL AND (SELECT private.is_store_admin())));
CREATE POLICY store_settings_admin_insert ON public.store_settings
  FOR INSERT TO authenticated WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY store_settings_admin_update ON public.store_settings
  FOR UPDATE TO authenticated USING ((SELECT private.is_store_admin()))
  WITH CHECK ((SELECT private.is_store_admin()));
CREATE POLICY store_settings_admin_delete ON public.store_settings
  FOR DELETE TO authenticated USING ((SELECT private.is_store_admin()));

-- Complete indexes for foreign keys identified by Supabase advisors.
CREATE INDEX IF NOT EXISTS admin_audit_log_actor_idx ON public.admin_audit_log(actor_user_id);
CREATE INDEX IF NOT EXISTS inventory_movements_actor_idx ON public.inventory_movements(actor_user_id);
CREATE INDEX IF NOT EXISTS order_items_product_idx ON public.order_items(product_id);
CREATE INDEX IF NOT EXISTS order_items_variant_idx ON public.order_items(variant_id);
CREATE INDEX IF NOT EXISTS payments_verified_by_idx ON public.payments(verified_by);
CREATE INDEX IF NOT EXISTS product_media_variant_product_idx ON public.product_media(variant_id,product_id);
CREATE INDEX IF NOT EXISTS shipping_rules_updated_by_idx ON public.shipping_serviceability_rules(updated_by);
CREATE INDEX IF NOT EXISTS store_settings_updated_by_idx ON public.store_settings(updated_by);
CREATE INDEX IF NOT EXISTS upi_profiles_verified_by_idx ON public.upi_payment_profiles(verified_by);
CREATE INDEX IF NOT EXISTS upi_profiles_updated_by_idx ON public.upi_payment_profiles(updated_by);

