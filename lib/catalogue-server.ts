import "server-only";

import { cache } from "react";
import { createClient } from "./supabase/server";
import { CatalogueLoadError, getCatalogueQueryFailures } from "./catalogue-errors.mjs";
import {
  collectionDefinitions,
  type CatalogueProduct,
  type ProductMedia,
  type ProductVariant,
} from "./catalogue";

type VariantRow = {
  id: string; product_id: string; sku: string | null; label: string;
  colour: string | null; design: string | null; price_paise: number | null;
  compare_at_price_paise: number | null; inventory_quantity: number;
  inventory_mode: "tracked" | "made_to_order" | "untracked"; is_active: boolean;
};
type ProductRow = { id: string; slug: string; name: string; description: string; product_variants: VariantRow[] };
type MediaRow = { id: string; product_id: string; variant_id: string | null; storage_path: string; alt_text: string; media_kind: ProductMedia["kind"]; sort_order: number };
type CollectionRow = { product_id: string; category_id: string; sort_order: number };
type CategoryRow = { id: string; slug: string };

async function loadPublishedCatalogue(): Promise<CatalogueProduct[]> {
  try {
    const supabase = await createClient();
    const [productResult, mediaResult, assignmentResult, categoryResult] = await Promise.all([
      supabase.from("store_products").select("id,slug,name,description,product_variants(id,product_id,sku,label,colour,design,price_paise,compare_at_price_paise,inventory_quantity,inventory_mode,is_active)")
        .eq("publication_status", "active").order("created_at", { ascending: false }),
      supabase.from("product_media").select("id,product_id,variant_id,storage_path,alt_text,media_kind,sort_order").order("sort_order"),
      supabase.from("product_collections").select("product_id,category_id,sort_order").order("sort_order"),
      supabase.from("store_categories").select("id,slug").eq("is_active", true),
    ]);

    const failures = getCatalogueQueryFailures({
      products: productResult,
      media: mediaResult,
      assignments: assignmentResult,
      categories: categoryResult,
    });
    if (failures.length > 0) {
      console.error("[catalogue] Published catalogue query failed:", failures.map(({ query }) => query));
      throw new CatalogueLoadError();
    }

    // Empty arrays are valid data: they represent a genuinely empty catalogue.
    const productRows = productResult.data as unknown as ProductRow[];
    const mediaRows = mediaResult.data as unknown as MediaRow[];
    const assignmentRows = assignmentResult.data as unknown as CollectionRow[];
    const categoryRows = categoryResult.data as unknown as CategoryRow[];
    const categorySlugById = new Map(categoryRows.map((category) => [category.id, category.slug]));

    return productRows.map((product) => {
      const productMediaRows = mediaRows.filter((item) => item.product_id === product.id);
      const toMedia = (item: MediaRow): ProductMedia => ({
        src: supabase.storage.from("product-media").getPublicUrl(item.storage_path).data.publicUrl,
        alt: item.alt_text,
        kind: item.media_kind,
      });
      const productMedia = productMediaRows.filter((item) => item.variant_id === null).map(toMedia);
      const variants: ProductVariant[] = (product.product_variants ?? [])
        .filter((variant) => variant.is_active)
        .map((variant) => {
          const variantMedia = productMediaRows.filter((item) => item.variant_id === variant.id).map(toMedia);
          const inventoryStatus = variant.inventory_mode === "made_to_order"
            ? "made_to_order"
            : variant.inventory_mode === "untracked"
              ? "in_stock"
              : variant.inventory_quantity > 0 ? "in_stock" : "out_of_stock";
          return {
            id: variant.id,
            sku: variant.sku,
            label: variant.label,
            colour: variant.colour,
            design: variant.design,
            pricePaise: variant.price_paise,
            compareAtPricePaise: variant.compare_at_price_paise,
            inventoryQuantity: variant.inventory_mode === "untracked" || variant.inventory_mode === "made_to_order"
              ? null : variant.inventory_quantity,
            inventoryStatus,
            media: variantMedia,
          };
        });
      const collectionSlugs = assignmentRows
        .filter((assignment) => assignment.product_id === product.id)
        .sort((a, b) => a.sort_order - b.sort_order)
        .map((assignment) => categorySlugById.get(assignment.category_id))
        .filter((slug): slug is string => Boolean(slug) && collectionDefinitions.some((definition) => definition.slug === slug));
      return {
        id: product.id,
        slug: product.slug,
        name: product.name,
        description: product.description,
        status: "active",
        collectionSlugs,
        media: productMedia,
        variants,
      };
    });
  } catch (error) {
    if (error instanceof CatalogueLoadError) throw error;
    console.error(
      "[catalogue] Published catalogue could not be loaded:",
      error instanceof Error ? error.message : "Unknown error",
    );
    throw new CatalogueLoadError();
  }
}

// React cache deduplicates catalogue reads during one server render/request.
// It deliberately does not keep product data across requests, so a publish or
// inventory change is visible on the next request without a stale persistent cache.
export const getPublishedCatalogue = cache(loadPublishedCatalogue);
