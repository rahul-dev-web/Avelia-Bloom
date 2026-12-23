export interface CartLine {
  productId: string;
  variantId: string;
  quantity: number;
}

export const CART_STORAGE_KEY = "avelia-bloom-cart-v1";
export const MAX_CART_LINE_QUANTITY = 99;

export function parseCartLines(value: unknown): CartLine[] {
  if (!Array.isArray(value)) return [];

  const lines: CartLine[] = [];
  for (const item of value) {
    if (
      typeof item !== "object" ||
      item === null ||
      !("productId" in item) ||
      !("variantId" in item) ||
      !("quantity" in item)
    ) continue;

    const candidate = item as Record<string, unknown>;
    if (
      typeof candidate.productId !== "string" ||
      typeof candidate.variantId !== "string" ||
      candidate.productId.length === 0 ||
      candidate.variantId.length === 0 ||
      typeof candidate.quantity !== "number" ||
      !Number.isInteger(candidate.quantity) ||
      candidate.quantity < 1 ||
      candidate.quantity > MAX_CART_LINE_QUANTITY
    ) continue;

    const existing = lines.find(
      (line) => line.productId === candidate.productId && line.variantId === candidate.variantId,
    );
    if (existing) {
      existing.quantity = Math.min(MAX_CART_LINE_QUANTITY, existing.quantity + candidate.quantity);
    } else {
      lines.push({
        productId: candidate.productId,
        variantId: candidate.variantId,
        quantity: candidate.quantity,
      });
    }
  }
  return lines;
}
