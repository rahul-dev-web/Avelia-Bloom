function toNonNegativePaise(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : 0;
}

export function getCheckoutAmountBreakdown(result) {
  const subtotalPaise = toNonNegativePaise(result.subtotalPaise);
  const shippingPaise = toNonNegativePaise(result.shippingPaise);
  const cgstPaise = toNonNegativePaise(result.cgstPaise);
  const sgstPaise = toNonNegativePaise(result.sgstPaise);
  const igstPaise = toNonNegativePaise(result.igstPaise);
  const cessPaise = toNonNegativePaise(result.cessPaise);
  const taxTotalPaise = toNonNegativePaise(result.taxTotalPaise);
  const totalPaise = toNonNegativePaise(result.totalPaise);
  const displayedTaxPartsPaise = cgstPaise + sgstPaise + igstPaise + cessPaise;
  const displayedTotalPaise = subtotalPaise + shippingPaise + taxTotalPaise;

  return {
    subtotalPaise,
    shippingPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
    cessPaise,
    taxTotalPaise,
    totalPaise,
    displayedTaxPartsPaise,
    displayedTotalPaise,
    taxPartsReconcile: displayedTaxPartsPaise === taxTotalPaise,
    totalReconciles: displayedTotalPaise === totalPaise,
  };
}
