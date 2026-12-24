
DROP POLICY IF EXISTS inventory_reservations_admin_read ON public.inventory_reservations;
DROP POLICY IF EXISTS shipping_rules_admin_read ON public.shipping_serviceability_rules;
DROP POLICY IF EXISTS upi_profiles_admin_read ON public.upi_payment_profiles;

DROP POLICY IF EXISTS store_categories_read ON public.store_categories;
CREATE POLICY store_categories_read ON public.store_categories
  FOR SELECT TO anon, authenticated
  USING (is_active OR (SELECT auth.uid()) IS NOT NULL AND (SELECT private.is_store_admin()));

DROP POLICY IF EXISTS store_products_read ON public.store_products;
CREATE POLICY store_products_read ON public.store_products
  FOR SELECT TO anon, authenticated
  USING (publication_status='active' OR ((SELECT auth.uid()) IS NOT NULL AND (SELECT private.is_store_admin())));

DROP POLICY IF EXISTS product_variants_read ON public.product_variants;
CREATE POLICY product_variants_read ON public.product_variants
  FOR SELECT TO anon, authenticated
  USING (
    (is_active AND EXISTS (SELECT 1 FROM public.store_products p WHERE p.id=product_variants.product_id AND p.publication_status='active'))
    OR ((SELECT auth.uid()) IS NOT NULL AND (SELECT private.is_store_admin()))
  );

DROP POLICY IF EXISTS product_media_read ON public.product_media;
CREATE POLICY product_media_read ON public.product_media
  FOR SELECT TO anon, authenticated
  USING (
    (
      EXISTS (SELECT 1 FROM public.store_products p WHERE p.id=product_media.product_id AND p.publication_status='active')
      AND (product_media.variant_id IS NULL OR EXISTS (
        SELECT 1 FROM public.product_variants v
        WHERE v.id=product_media.variant_id AND v.product_id=product_media.product_id AND v.is_active
      ))
    )
    OR ((SELECT auth.uid()) IS NOT NULL AND (SELECT private.is_store_admin()))
  );

DROP POLICY IF EXISTS product_collections_read ON public.product_collections;
CREATE POLICY product_collections_read ON public.product_collections
  FOR SELECT TO anon, authenticated
  USING (
    (
      EXISTS (SELECT 1 FROM public.store_products p WHERE p.id=product_collections.product_id AND p.publication_status='active')
      AND EXISTS (SELECT 1 FROM public.store_categories c WHERE c.id=product_collections.category_id AND c.is_active)
    )
    OR ((SELECT auth.uid()) IS NOT NULL AND (SELECT private.is_store_admin()))
  );

DROP POLICY IF EXISTS store_settings_read ON public.store_settings;
CREATE POLICY store_settings_read ON public.store_settings
  FOR SELECT TO anon, authenticated
  USING (is_public OR ((SELECT auth.uid()) IS NOT NULL AND (SELECT private.is_store_admin())));

