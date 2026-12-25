import assert from "node:assert/strict";
import test from "node:test";
import { CatalogueLoadError, getCatalogueQueryFailures } from "./catalogue-errors.mjs";

test("empty query results are valid and do not become catalogue failures", () => {
  const failures = getCatalogueQueryFailures({
    products: { data: [], error: null },
    media: { data: [], error: null },
    assignments: { data: [], error: null },
    categories: { data: [], error: null },
  });

  assert.deepEqual(failures, []);
});

test("a Supabase query error is reported by query name", () => {
  const failures = getCatalogueQueryFailures({
    products: { data: [], error: null },
    media: { data: null, error: { code: "XX000", message: "query failed" } },
  });

  assert.equal(failures.length, 1);
  assert.equal(failures[0].query, "media");
});

test("missing result data is not mistaken for a genuinely empty table", () => {
  const failures = getCatalogueQueryFailures({
    products: { data: null, error: null },
  });

  assert.deepEqual(failures.map(({ query }) => query), ["products"]);
});

test("catalogue errors expose a stable safe code without database details", () => {
  const error = new CatalogueLoadError();

  assert.equal(error.name, "CatalogueLoadError");
  assert.equal(error.code, "CATALOGUE_UNAVAILABLE");
  assert.equal(error.message, "The catalogue is temporarily unavailable.");
});
