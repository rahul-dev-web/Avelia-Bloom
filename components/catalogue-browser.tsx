"use client";

import { useMemo, useState } from "react";
import { CatalogueProductCard } from "./catalogue-product-card";
import {
  collectionDefinitions,
  type CatalogueProduct,
  type InventoryStatus,
  type ProductVariant,
} from "../lib/catalogue";
import styles from "./catalogue-browser.module.css";

type CatalogueBrowserProps = {
  products: CatalogueProduct[];
  collectionSlug?: string;
};

const productCollections = collectionDefinitions.filter(
  (collection) => collection.kind === "products",
);

const availabilityLabels: Record<InventoryStatus, string> = {
  in_stock: "In stock",
  out_of_stock: "Out of stock",
  made_to_order: "Made to order",
  unknown: "Availability to be confirmed",
};

function getAvailability(variant: ProductVariant): InventoryStatus {
  if (
    variant.inventoryStatus === "out_of_stock" ||
    variant.inventoryQuantity === 0
  ) {
    return "out_of_stock";
  }

  return variant.inventoryStatus;
}

function searchableProductText(product: CatalogueProduct) {
  const collectionTitles = product.collectionSlugs.map(
    (slug) =>
      collectionDefinitions.find((collection) => collection.slug === slug)
        ?.title ?? slug,
  );

  const variantTerms = product.variants.flatMap((variant) => [
    variant.label,
    variant.colour ?? "",
    variant.design ?? "",
    variant.sku ?? "",
  ]);

  return [
    product.name,
    product.description,
    product.slug,
    ...collectionTitles,
    ...variantTerms,
  ]
    .join(" ")
    .toLocaleLowerCase("en-IN");
}

export function CatalogueBrowser({
  products,
  collectionSlug,
}: CatalogueBrowserProps) {
  const [query, setQuery] = useState("");
  const [selectedCollection, setSelectedCollection] = useState("all");
  const [selectedColour, setSelectedColour] = useState("all");
  const [selectedAvailability, setSelectedAvailability] = useState("all");

  const colourOptions = useMemo(
    () =>
      Array.from(
        new Set(
          products.flatMap((product) =>
            product.variants
              .map((variant) => variant.colour?.trim() ?? "")
              .filter((colour) => colour.length > 0),
          ),
        ),
      ).sort((a, b) => a.localeCompare(b, "en-IN")),
    [products],
  );

  const availabilityOptions = useMemo(() => {
    const order: InventoryStatus[] = [
      "in_stock",
      "made_to_order",
      "out_of_stock",
      "unknown",
    ];
    const present = new Set(
      products.flatMap((product) =>
        product.variants.map((variant) => getAvailability(variant)),
      ),
    );
    return order.filter((status) => present.has(status));
  }, [products]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("en-IN");

    return products.filter((product) => {
      if (
        normalizedQuery &&
        !searchableProductText(product).includes(normalizedQuery)
      ) {
        return false;
      }

      if (
        !collectionSlug &&
        selectedCollection !== "all" &&
        !product.collectionSlugs.includes(selectedCollection)
      ) {
        return false;
      }

      if (
        selectedColour !== "all" &&
        !product.variants.some((variant) => variant.colour === selectedColour)
      ) {
        return false;
      }

      if (
        selectedAvailability !== "all" &&
        !product.variants.some(
          (variant) => getAvailability(variant) === selectedAvailability,
        )
      ) {
        return false;
      }

      return true;
    });
  }, [
    products,
    query,
    collectionSlug,
    selectedCollection,
    selectedColour,
    selectedAvailability,
  ]);

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedCollection !== "all" ||
    selectedColour !== "all" ||
    selectedAvailability !== "all";

  function clearFilters() {
    setQuery("");
    setSelectedCollection("all");
    setSelectedColour("all");
    setSelectedAvailability("all");
  }

  const resultCount =
    filteredProducts.length === products.length
      ? `${products.length} products`
      : `${filteredProducts.length} of ${products.length} products`;

  return (
    <section className="catalogue-results page-width" aria-label="Catalogue products">
      <div className="catalogue-results-heading">
        <h2>{collectionSlug ? "In this edit" : "All designs"}</h2>
        <span aria-live="polite">{resultCount}</span>
      </div>

      <form
        className={`${styles.toolbar} ${collectionSlug ? styles.toolbarScoped : ""}`}
        role="search"
        onSubmit={(event) => event.preventDefault()}
      >
        <label className={styles.field}>
          <span>Search designs</span>
          <input
            type="search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search by name, design or colour"
            aria-label="Search products by name, description, design or colour"
          />
        </label>

        {!collectionSlug ? (
          <label className={styles.field}>
            <span>Collection</span>
            <select
              value={selectedCollection}
              onChange={(event) => setSelectedCollection(event.target.value)}
              aria-label="Filter by collection"
            >
              <option value="all">All collections</option>
              {productCollections.map((collection) => (
                <option key={collection.slug} value={collection.slug}>
                  {collection.title}
                </option>
              ))}
            </select>
          </label>
        ) : null}

        <label className={styles.field}>
          <span>Colour</span>
          <select
            value={selectedColour}
            onChange={(event) => setSelectedColour(event.target.value)}
            disabled={colourOptions.length === 0}
            aria-label="Filter by product colour"
          >
            <option value="all">
              {colourOptions.length > 0 ? "All colours" : "No approved colours yet"}
            </option>
            {colourOptions.map((colour) => (
              <option key={colour} value={colour}>
                {colour}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span>Availability</span>
          <select
            value={selectedAvailability}
            onChange={(event) => setSelectedAvailability(event.target.value)}
            disabled={availabilityOptions.length === 0}
            aria-label="Filter by availability"
          >
            <option value="all">
              {availabilityOptions.length > 0
                ? "All availability"
                : "No inventory data yet"}
            </option>
            {availabilityOptions.map((status) => (
              <option key={status} value={status}>
                {availabilityLabels[status]}
              </option>
            ))}
          </select>
        </label>

        <div className={styles.toolbarFooter}>
          <p>
            {products.length === 0
              ? "Colour and availability filters will activate when approved product variants and inventory are published."
              : "Filter options are based on the published product and variant data."}
          </p>
          <button
            className={styles.clearButton}
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveFilters}
          >
            Clear filters
          </button>
        </div>
      </form>

      {products.length === 0 ? (
        <div className="catalogue-empty-state">
          <p className="eyebrow">
            {collectionSlug ? "Coming into focus" : "The catalogue is taking shape"}
          </p>
          <h2>
            {collectionSlug
              ? "No approved designs are published here yet."
              : "Products are not published yet."}
          </h2>
          <p>
            {collectionSlug
              ? "This collection will show products only after their colour, design, photographs, price and availability are confirmed."
              : "Final product names, photographs, prices and stock have not been approved. Nothing on this page is available to purchase yet."}
          </p>
        </div>
      ) : filteredProducts.length > 0 ? (
        <div className="catalogue-product-grid">
          {filteredProducts.map((product) => (
            <CatalogueProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="catalogue-empty-state">
          <p className="eyebrow">Try another search</p>
          <h2>No designs match these filters.</h2>
          <p>Change your search or clear the filters to see the available designs.</p>
          <button
            className={styles.emptyClearButton}
            type="button"
            onClick={clearFilters}
          >
            Clear filters
          </button>
        </div>
      )}
    </section>
  );
}
