"use client";

import { useEffect, useMemo, useState } from "react";
import { CatalogueProductCard } from "./catalogue-product-card";
import {
  collectionDefinitions,
  type CatalogueProduct,
  type InventoryStatus,
} from "../lib/catalogue";
import {
  matchesVariantFilters,
  serializeCatalogueFilters,
  sortCatalogueProducts,
  type CatalogueFilters,
  type CatalogueSort,
} from "../lib/catalogue-browser.mjs";
import styles from "./catalogue-browser.module.css";

type CatalogueBrowserProps = {
  products: CatalogueProduct[];
  collectionSlug?: string;
  initialFilters?: CatalogueFilters;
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

const sortLabels: Record<CatalogueSort, string> = {
  newest: "Newest",
  "price-asc": "Price: low to high",
  "price-desc": "Price: high to low",
};

function isSort(value: string | undefined): value is CatalogueSort {
  return value === "newest" || value === "price-asc" || value === "price-desc";
}

function isAvailability(value: string | undefined): value is InventoryStatus {
  return value === "in_stock" || value === "out_of_stock" ||
    value === "made_to_order" || value === "unknown";
}

export function CatalogueBrowser({
  products,
  collectionSlug,
  initialFilters,
}: CatalogueBrowserProps) {
  const [query, setQuery] = useState(initialFilters?.query ?? "");
  const [selectedCollection, setSelectedCollection] = useState(() => {
    const value = initialFilters?.collection;
    return !collectionSlug && value && productCollections.some((item) => item.slug === value)
      ? value
      : "all";
  });
  const [selectedColour, setSelectedColour] = useState(initialFilters?.colour ?? "all");
  const [selectedAvailability, setSelectedAvailability] = useState<InventoryStatus | "all">(
    isAvailability(initialFilters?.availability) ? initialFilters.availability : "all",
  );
  const [sort, setSort] = useState<CatalogueSort>(
    isSort(initialFilters?.sort) ? initialFilters.sort : "newest",
  );
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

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
        product.variants.map((variant) =>
          variant.inventoryStatus === "out_of_stock" || variant.inventoryQuantity === 0
            ? "out_of_stock"
            : variant.inventoryStatus,
        ),
      ),
    );
    return order.filter((status) => present.has(status));
  }, [products]);

  // Treat URL/state colours that are no longer present in the live catalogue
  // as "all" without a cascading state update inside an effect.
  const activeColour = selectedColour === "all" || colourOptions.includes(selectedColour)
    ? selectedColour
    : "all";

  useEffect(() => {
    const serialized = serializeCatalogueFilters(
      window.location.search,
      {
        query,
        collection: selectedCollection,
        colour: activeColour,
        availability: selectedAvailability,
        sort,
      },
      Boolean(collectionSlug),
    );
    const nextUrl = window.location.pathname +
      (serialized ? "?" + serialized : "") +
      window.location.hash;
    const currentUrl = window.location.pathname +
      window.location.search +
      window.location.hash;

    if (nextUrl !== currentUrl) {
      window.history.replaceState(window.history.state, "", nextUrl);
    }
  }, [query, selectedCollection, activeColour, selectedAvailability, sort, collectionSlug]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase("en-IN");

    return products.filter((product) => {
      if (normalizedQuery) {
        const collectionTitles = product.collectionSlugs.map(
          (slug) =>
            collectionDefinitions.find((collection) => collection.slug === slug)?.title ?? slug,
        );
        const variantTerms = product.variants.flatMap((variant) => [
          variant.label,
          variant.colour ?? "",
          variant.design ?? "",
          variant.sku ?? "",
        ]);
        const searchableText = [
          product.name,
          product.description,
          product.slug,
          ...collectionTitles,
          ...variantTerms,
        ].join(" ").toLocaleLowerCase("en-IN");

        if (!searchableText.includes(normalizedQuery)) return false;
      }

      if (
        !collectionSlug &&
        selectedCollection !== "all" &&
        !product.collectionSlugs.includes(selectedCollection)
      ) {
        return false;
      }

      return matchesVariantFilters(
        product.variants,
        activeColour,
        selectedAvailability,
      );
    });
  }, [
    products,
    query,
    collectionSlug,
    selectedCollection,
    activeColour,
    selectedAvailability,
  ]);

  const sortedProducts = useMemo(
    () => sortCatalogueProducts(filteredProducts, sort),
    [filteredProducts, sort],
  );

  const hasActiveFilters =
    query.trim().length > 0 ||
    selectedCollection !== "all" ||
    activeColour !== "all" ||
    selectedAvailability !== "all";
  const hasActiveCriteria = hasActiveFilters || sort !== "newest";
  const activeFilterCount = [
    query.trim().length > 0,
    selectedCollection !== "all",
    activeColour !== "all",
    selectedAvailability !== "all",
    sort !== "newest",
  ].filter(Boolean).length;
  const resultCount =
    filteredProducts.length === products.length
      ? `${products.length} products`
      : `${filteredProducts.length} of ${products.length} products`;

  function clearFilters() {
    setQuery("");
    setSelectedCollection("all");
    setSelectedColour("all");
    setSelectedAvailability("all");
    setSort("newest");
    setMobileFiltersOpen(false);
  }

  return (
    <section className="catalogue-results page-width" aria-label="Catalogue products">
      <div className={styles.filterHeader}>
        <button
          className={styles.mobileFilterToggle}
          type="button"
          aria-expanded={mobileFiltersOpen}
          aria-controls="catalogue-filter-controls"
          onClick={() => setMobileFiltersOpen((open) => !open)}
        >
          {mobileFiltersOpen ? "Hide filters" : "Filter & sort"}
          {activeFilterCount > 0 ? <span className={styles.activeCount}>{activeFilterCount}</span> : null}
        </button>
        <span className={styles.resultCount} aria-live="polite">{resultCount}</span>
      </div>

      <form
        id="catalogue-filter-controls"
        className={`${styles.toolbar} ${collectionSlug ? styles.toolbarScoped : ""} ${mobileFiltersOpen ? styles.toolbarMobileOpen : ""}`}
        role="search"
        aria-label="Catalogue filters and sorting"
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
            value={activeColour}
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
            onChange={(event) => setSelectedAvailability(event.target.value as InventoryStatus | "all")}
            disabled={availabilityOptions.length === 0}
            aria-label="Filter by product availability"
          >
            <option value="all">
              {availabilityOptions.length > 0 ? "All availability" : "No inventory data yet"}
            </option>
            {availabilityOptions.map((status) => (
              <option key={status} value={status}>
                {availabilityLabels[status]}
              </option>
            ))}
          </select>
        </label>

        <label className={styles.field}>
          <span>Sort by</span>
          <select
            value={sort}
            onChange={(event) => setSort(event.target.value as CatalogueSort)}
            aria-label="Sort products"
          >
            {Object.entries(sortLabels).map(([value, label]) => (
              <option key={value} value={value}>{label}</option>
            ))}
          </select>
        </label>

        <div className={styles.toolbarFooter}>
          <p>
            {products.length === 0
              ? "Filters and sorting will use approved product and variant data once the client publishes it."
              : "Filter options are based on published product and variant data."}
          </p>
          <button
            className={styles.clearButton}
            type="button"
            onClick={clearFilters}
            disabled={!hasActiveCriteria}
          >
            Clear all
          </button>
        </div>
      </form>

      {hasActiveCriteria ? (
        <div className={styles.activeFilters} aria-label="Active filters and sorting">
          {query.trim() ? (
            <button className={styles.filterChip} type="button" onClick={() => setQuery("")}>
              Search: {query.trim()} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {selectedCollection !== "all" ? (
            <button className={styles.filterChip} type="button" onClick={() => setSelectedCollection("all")}>
              {productCollections.find((item) => item.slug === selectedCollection)?.title ?? selectedCollection}
              <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {activeColour !== "all" ? (
            <button className={styles.filterChip} type="button" onClick={() => setSelectedColour("all")}>
              Colour: {activeColour} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {selectedAvailability !== "all" ? (
            <button className={styles.filterChip} type="button" onClick={() => setSelectedAvailability("all")}>
              {availabilityLabels[selectedAvailability]} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          {sort !== "newest" ? (
            <button className={styles.filterChip} type="button" onClick={() => setSort("newest")}>
              Sort: {sortLabels[sort]} <span aria-hidden="true">×</span>
            </button>
          ) : null}
          <button className={styles.clearAllChip} type="button" onClick={clearFilters}>Clear all</button>
        </div>
      ) : null}

      {products.length === 0 ? (
        <div className="catalogue-empty-state">
          <p className="eyebrow">
            {collectionSlug ? "Coming into focus" : "The catalogue is taking shape"}
          </p>
          <h2>
            {collectionSlug ? "No approved designs are published here yet." : "Products are not published yet."}
          </h2>
          <p>
            {collectionSlug
              ? "This collection will show products only after their colour, design, photographs, price and availability are confirmed."
              : "Final product names, photographs, prices and stock have not been approved. Nothing on this page is available to purchase yet."}
          </p>
        </div>
      ) : sortedProducts.length > 0 ? (
        <div className="catalogue-product-grid">
          {sortedProducts.map((product) => (
            <CatalogueProductCard key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="catalogue-empty-state">
          <p className="eyebrow">Try another search</p>
          <h2>No designs match these filters.</h2>
          <p>Change your search or clear the filters to see the available designs.</p>
          <button className={styles.emptyClearButton} type="button" onClick={clearFilters}>
            Clear all
          </button>
        </div>
      )}
    </section>
  );
}
