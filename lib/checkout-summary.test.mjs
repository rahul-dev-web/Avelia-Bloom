import assert from "node:assert/strict";
import test from "node:test";
import { getCheckoutAmountBreakdown } from "./checkout-summary.mjs";

test("checkout presentation separates base shipping from tax to reconcile the server total", () => {
  const breakdown = getCheckoutAmountBreakdown({
    subtotalPaise: 10000,
    shippingPaise: 1000,
    cgstPaise: 900,
    sgstPaise: 900,
    igstPaise: 0,
    cessPaise: 20,
    taxTotalPaise: 1820,
    totalPaise: 12820,
  });

  assert.equal(breakdown.displayedTaxPartsPaise, 1820);
  assert.equal(breakdown.displayedTotalPaise, 12820);
  assert.equal(breakdown.taxPartsReconcile, true);
  assert.equal(breakdown.totalReconciles, true);
});

test("invalid or negative amounts are not added to the displayed checkout total", () => {
  const breakdown = getCheckoutAmountBreakdown({
    subtotalPaise: 10000,
    shippingPaise: -1,
    cgstPaise: 0,
    sgstPaise: 0,
    igstPaise: 0,
    cessPaise: 0,
    taxTotalPaise: 0,
    totalPaise: 10000,
  });

  assert.equal(breakdown.shippingPaise, 0);
  assert.equal(breakdown.displayedTotalPaise, 10000);
  assert.equal(breakdown.totalReconciles, true);
});
