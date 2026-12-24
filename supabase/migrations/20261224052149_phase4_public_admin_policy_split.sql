
DROP POLICY IF EXISTS store_categories_read ON public.store_categories;
CREATE POLICY store_categories_anon_read ON public.store_categories
  FOR SELECT TO anon USING (is_active);
CREATE POLICY store_categories_authenticated_read ON public.store_categories
  FOR SELECT TO authenticated USING (is_active OR (SELECT private.is_store_admin()));

DROP POLICY IF EXISTS store_products_read ON public.store_products;
CREATE POLICY store_products_anon_read ON public.store_products
  FOR SELECT TO anon USING (publication_status='active');
CREATE POLICY store_products_authenticated_read ON public.store_products
  FOR SELECT TO authenticated USING (publication_status='active' OR (SELECT private.is_store_admin()));

DROP POLICY IF EXISTS product_variants_read ON public.product_variants;
CREATE POLICY product_variants_anon_read ON public.product_variants
  FOR SELECT TO anon USING (
    is_active AND EXISTS (
      SELECT 1 FROM public.store_products p
      WHERE p.id=product_variants.product_id AND p.publication_status='active'
    )
  );
CREATE POLICY product_variants_authenticated_read ON public.product_variants
  FOR SELECT TO authenticated USING (
    (
      is_active AND EXISTS (
        SELECT 1 FROM public.store_products p
        WHERE p.id=product_variants.product_id AND p.publication_status='active'
      )
    ) OR (SELECT private.is_store_admin())
  );

DROP POLICY IF EXISTS product_media_read ON public.product_media;
CREATE POLICY product_media_anon_read ON public.product_media
  FOR SELECT TO anon USING (
    EXISTS (SELECT 1 FROM public.store_products p
      WHERE p.id=product_media.product_id AND p.publication_status='active')
    AND (product_media.variant_id IS NULL OR EXISTS (
      SELECT 1 FROM public.product_variants v
      WHERE v.id=product_media.variant_id AND v.product_id=product_media.product_id AND v.is_active
    ))
  );
CREATE POLICY product_media_authenticated_read ON public.product_media
  FOR SELECT TO authenticated USING (
    (
      EXISTS (SELECT 1 FROM public.store_products p
        WHERE p.id=product_media.product_id AND p.publication_status='active')
      AND (product_media.variant_id IS NULL OR EXISTS (
        SELECT 1 FROM public.product_variants v
        WHERE v.id=product_media.variant_id AND v.product_id=product_media.product_id AND v.is_active
      ))
    ) OR (SELECT private.is_store_admin())
  );

DROP POLICY IF EXISTS product_collections_read ON public.product_collections;
CREATE POLICY product_collections_anon_read ON public.product_collections
  FOR SELECT TO anon USING (
    EXISTS (SELECT 1 FROM public.store_products p
      WHERE p.id=product_collections.product_id AND p.publication_status='active')
    AND EXISTS (SELECT 1 FROM public.store_categories c
      WHERE c.id=product_collections.category_id AND c.is_active)
  );
CREATE POLICY product_collections_authenticated_read ON public.product_collections
  FOR SELECT TO authenticated USING (
    (
      EXISTS (SELECT 1 FROM public.store_products p
        WHERE p.id=product_collections.product_id AND p.publication_status='active')
      AND EXISTS (SELECT 1 FROM public.store_categories c
        WHERE c.id=product_collections.category_id AND c.is_active)
    ) OR (SELECT private.is_store_admin())
  );

DROP POLICY IF EXISTS store_settings_read ON public.store_settings;
CREATE POLICY store_settings_anon_read ON public.store_settings
  FOR SELECT TO anon USING (is_public);
CREATE POLICY store_settings_authenticated_read ON public.store_settings
  FOR SELECT TO authenticated USING (is_public OR (SELECT private.is_store_admin()));

