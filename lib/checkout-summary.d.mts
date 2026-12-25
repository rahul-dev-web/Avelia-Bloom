export interface CheckoutAmountInput {
  subtotalPaise: number;
  shippingPaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise: number;
  taxTotalPaise: number;
  totalPaise: number;
}

export interface CheckoutAmountBreakdown extends CheckoutAmountInput {
  displayedTaxPartsPaise: number;
  displayedTotalPaise: number;
  taxPartsReconcile: boolean;
  totalReconciles: boolean;
}

export declare function getCheckoutAmountBreakdown(
  result: CheckoutAmountInput,
): CheckoutAmountBreakdown;
