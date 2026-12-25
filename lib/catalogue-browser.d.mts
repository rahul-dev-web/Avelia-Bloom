import type { CatalogueProduct, ProductVariant, InventoryStatus } from "./catalogue.js";

export type CatalogueSort = "newest" | "price-asc" | "price-desc";

export interface CatalogueFilters {
  query?: string;
  collection?: string;
  colour?: string;
  availability?: string;
  sort?: string;
}

export declare function getLowestPricePaise(product: CatalogueProduct): number | null;
export declare function sortCatalogueProducts(products: CatalogueProduct[], sort?: CatalogueSort): CatalogueProduct[];
export declare function matchesVariantFilters(
  variants: ProductVariant[],
  colour?: string,
  availability?: InventoryStatus | "all",
): boolean;
export declare function serializeCatalogueFilters(
  currentSearch: string,
  filters: CatalogueFilters,
  collectionScoped?: boolean,
): string;
