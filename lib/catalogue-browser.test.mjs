import assert from "node:assert/strict";
import test from "node:test";
import {
  getLowestPricePaise,
  matchesVariantFilters,
  serializeCatalogueFilters,
  sortCatalogueProducts,
} from "./catalogue-browser.mjs";

function product(id, prices) {
  return {
    id,
    variants: prices.map((pricePaise, index) => ({
      id: id + "-" + index,
      pricePaise,
    })),
  };
}

test("price sorting uses each product's lowest published variant price", () => {
  const products = [
    product("middle", [70000, 55000]),
    product("low", [29900]),
    product("unknown", [null]),
    product("high", [99000]),
  ];

  assert.deepEqual(sortCatalogueProducts(products, "price-asc").map((item) => item.id), [
    "low", "middle", "high", "unknown",
  ]);
  assert.deepEqual(sortCatalogueProducts(products, "price-desc").map((item) => item.id), [
    "high", "middle", "low", "unknown",
  ]);
  assert.deepEqual(sortCatalogueProducts(products, "newest").map((item) => item.id), [
    "middle", "low", "unknown", "high",
  ]);
  assert.equal(getLowestPricePaise(products[0]), 55000);
  assert.equal(getLowestPricePaise(products[2]), null);
});

test("colour and availability filters must match the same variant", () => {
  const variants = [
    { colour: "Black", inventoryStatus: "in_stock", inventoryQuantity: 2 },
    { colour: "Beige", inventoryStatus: "out_of_stock", inventoryQuantity: 0 },
  ];

  assert.equal(matchesVariantFilters(variants, "Black", "in_stock"), true);
  assert.equal(matchesVariantFilters(variants, "Black", "out_of_stock"), false);
  assert.equal(matchesVariantFilters(variants, "Beige", "out_of_stock"), true);
  assert.equal(matchesVariantFilters(variants, "all", "all"), true);
});

test("URL serialization persists supported filters and preserves unrelated parameters", () => {
  const query = serializeCatalogueFilters("?campaign=spring", {
    query: "black tote",
    collection: "black-vibes",
    colour: "Black",
    availability: "in_stock",
    sort: "price-asc",
  });

  const params = new URLSearchParams(query);
  assert.equal(params.get("campaign"), "spring");
  assert.equal(params.get("q"), "black tote");
  assert.equal(params.get("collection"), "black-vibes");
  assert.equal(params.get("colour"), "Black");
  assert.equal(params.get("availability"), "in_stock");
  assert.equal(params.get("sort"), "price-asc");
});

test("clearing filters removes defaults and scoped collection routes never retain collection filters", () => {
  const query = serializeCatalogueFilters("?q=old&collection=old&colour=Black&sort=price-desc", {
    query: "",
    collection: "black-vibes",
    colour: "all",
    availability: "all",
    sort: "newest",
  }, true);

  const params = new URLSearchParams(query);
  assert.equal(params.has("q"), false);
  assert.equal(params.has("collection"), false);
  assert.equal(params.has("colour"), false);
  assert.equal(params.has("sort"), false);
});
