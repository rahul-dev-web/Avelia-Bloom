export type ProductPublicationStatus = "draft" | "active" | "archived";
export type InventoryStatus = "in_stock" | "out_of_stock" | "made_to_order" | "unknown";

export interface ProductMedia {
  src: string;
  alt: string;
  kind: "front" | "back" | "detail" | "lifestyle" | "other";
}

export interface ProductVariant {
  id: string;
  sku: string | null;
  label: string;
  colour: string | null;
  design: string | null;
  pricePaise: number | null;
  compareAtPricePaise: number | null;
  inventoryQuantity: number | null;
  inventoryStatus: InventoryStatus;
  media: ProductMedia[];
}

export interface CatalogueProduct {
  id: string;
  slug: string;
  name: string;
  description: string;
  status: ProductPublicationStatus;
  collectionSlugs: string[];
  media: ProductMedia[];
  variants: ProductVariant[];
}

export interface CollectionDefinition {
  slug: string;
  title: string;
  description: string;
  menuDescription: string;
  kind: "products" | "customisation";
  classificationNote: string | null;
}

export const collectionDefinitions: CollectionDefinition[] = [
  {
    slug: "black-vibes",
    title: "Black Vibes",
    description: "A darker mood, made to go with your everyday.",
    menuDescription: "Black designs only",
    kind: "products",
    classificationNote: null,
  },
  {
    slug: "double-take",
    title: "Double Take",
    description: "Two-tone directions with a little contrast.",
    menuDescription: "Dual-colour designs",
    kind: "products",
    classificationNote: null,
  },
  {
    slug: "beige-mood",
    title: "Beige Mood",
    description: "Soft neutrals for a quieter kind of statement.",
    menuDescription: "Beige and off-white designs",
    kind: "products",
    classificationNote: "The exact off-white versus beige shade mapping still needs owner approval.",
  },
  {
    slug: "vibe-it-your-way",
    title: "Vibe It Your Way",
    description: "A space for ideas that feel personal.",
    menuDescription: "Customisation",
    kind: "customisation",
    classificationNote: "Customisation options, pricing and approval steps are not finalised; requests are not open yet.",
  },
];

// No saleable products are seeded until names, designs, photos, prices and stock
// are approved. Prototype artwork is intentionally excluded from this array.
export const catalogueProducts: CatalogueProduct[] = [];

export function getCollectionBySlug(slug: string) {
  return collectionDefinitions.find((collection) => collection.slug === slug);
}

export function getActiveProducts() {
  return catalogueProducts.filter((product) => product.status === "active");
}

export function getProductsForCollection(slug: string) {
  return getActiveProducts().filter((product) => product.collectionSlugs.includes(slug));
}

export function getActiveProductBySlug(slug: string) {
  return getActiveProducts().find((product) => product.slug === slug);
}

export function formatPrice(paise: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 2,
  }).format(paise / 100);
}
