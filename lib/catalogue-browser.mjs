function getAvailability(variant) {
  if (variant.inventoryStatus === "out_of_stock" || variant.inventoryQuantity === 0) {
    return "out_of_stock";
  }
  return variant.inventoryStatus;
}

export function getLowestPricePaise(product) {
  const prices = product.variants
    .map((variant) => variant.pricePaise)
    .filter((price) => Number.isSafeInteger(price) && price >= 0);
  return prices.length > 0 ? Math.min(...prices) : null;
}

// The server query already orders products newest-first. Preserve that order
// for the default sort; price sorts operate on a copy and keep unknown prices last.
export function sortCatalogueProducts(products, sort = "newest") {
  const sorted = [...products];
  if (sort === "newest") return sorted;

  return sorted.sort((left, right) => {
    const leftPrice = getLowestPricePaise(left);
    const rightPrice = getLowestPricePaise(right);
    if (leftPrice === null && rightPrice === null) return 0;
    if (leftPrice === null) return 1;
    if (rightPrice === null) return -1;
    return sort === "price-desc" ? rightPrice - leftPrice : leftPrice - rightPrice;
  });
}

export function matchesVariantFilters(variants, colour = "all", availability = "all") {
  if (colour === "all" && availability === "all") return true;
  return variants.some((variant) =>
    (colour === "all" || (variant.colour ?? "").trim() === colour) &&
    (availability === "all" || getAvailability(variant) === availability)
  );
}

export function serializeCatalogueFilters(currentSearch, filters, collectionScoped = false) {
  const params = new URLSearchParams(currentSearch);
  const values = [
    ["q", (filters.query ?? "").trim()],
    ["collection", collectionScoped ? "" : (filters.collection ?? "")],
    ["colour", filters.colour ?? ""],
    ["availability", filters.availability ?? ""],
    ["sort", filters.sort === "price-asc" || filters.sort === "price-desc" ? filters.sort : ""],
  ];

  for (const [key, rawValue] of values) {
    const value = rawValue === "all" ? "" : rawValue;
    if (value) params.set(key, value);
    else params.delete(key);
  }

  return params.toString();
}
