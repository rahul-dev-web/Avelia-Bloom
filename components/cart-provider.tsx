"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { catalogueProducts } from "../lib/catalogue";
import { CART_STORAGE_KEY, MAX_CART_LINE_QUANTITY, parseCartLines, type CartLine } from "../lib/cart";

interface CartContextValue {
  lines: CartLine[];
  itemCount: number;
  isReady: boolean;
  addItem: (productId: string, variantId: string, quantity: number) => boolean;
  updateQuantity: (productId: string, variantId: string, quantity: number) => void;
  removeItem: (productId: string, variantId: string) => void;
}

const CartContext = createContext<CartContextValue | null>(null);

function findSellableVariant(productId: string, variantId: string) {
  const product = catalogueProducts.find((item) => item.id === productId && item.status === "active");
  const variant = product?.variants.find((item) => item.id === variantId);
  if (
    !product ||
    !variant ||
    variant.pricePaise === null ||
    !Number.isInteger(variant.pricePaise) ||
    variant.pricePaise < 0 ||
    variant.inventoryQuantity === 0 ||
    (variant.inventoryStatus !== "in_stock" && variant.inventoryStatus !== "made_to_order")
  ) return null;

  return { product, variant };
}

export function CartProvider({ children }: { children: ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]);
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    try {
      const stored = window.localStorage.getItem(CART_STORAGE_KEY);
      if (stored) setLines(parseCartLines(JSON.parse(stored) as unknown));
    } catch {
      setLines([]);
    } finally {
      setIsReady(true);
    }
  }, []);

  useEffect(() => {
    if (!isReady) return;
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // The cart remains usable for this tab when browser storage is unavailable.
    }
  }, [isReady, lines]);

  const addItem = useCallback((productId: string, variantId: string, quantity: number) => {
    const sellable = findSellableVariant(productId, variantId);
    if (!sellable || !Number.isInteger(quantity) || quantity < 1) return false;

    setLines((current) => {
      const existing = current.find((line) => line.productId === productId && line.variantId === variantId);
      const currentQuantity = existing?.quantity ?? 0;
      const requested = Math.min(MAX_CART_LINE_QUANTITY, currentQuantity + quantity);
      const nextQuantity = sellable.variant.inventoryQuantity === null
        ? requested
        : Math.min(requested, sellable.variant.inventoryQuantity);
      if (nextQuantity < 1) return current;
      if (existing) {
        return current.map((line) =>
          line.productId === productId && line.variantId === variantId
            ? { ...line, quantity: nextQuantity }
            : line,
        );
      }
      return [...current, { productId, variantId, quantity: nextQuantity }];
    });

    return true;
  }, []);

  const updateQuantity = useCallback((productId: string, variantId: string, quantity: number) => {
    if (quantity <= 0) {
      setLines((current) => current.filter(
        (line) => line.productId !== productId || line.variantId !== variantId,
      ));
      return;
    }

    const sellable = findSellableVariant(productId, variantId);
    if (!sellable || !Number.isInteger(quantity)) return;
    const nextQuantity = Math.min(
      MAX_CART_LINE_QUANTITY,
      sellable.variant.inventoryQuantity ?? MAX_CART_LINE_QUANTITY,
      quantity,
    );
    setLines((current) => current.map((line) =>
      line.productId === productId && line.variantId === variantId
        ? { ...line, quantity: nextQuantity }
        : line,
    ));
  }, []);

  const removeItem = useCallback((productId: string, variantId: string) => {
    setLines((current) => current.filter(
      (line) => line.productId !== productId || line.variantId !== variantId,
    ));
  }, []);

  const itemCount = useMemo(
    () => lines.reduce((total, line) => total + line.quantity, 0),
    [lines],
  );

  const value = useMemo(
    () => ({ lines, itemCount, isReady, addItem, updateQuantity, removeItem }),
    [lines, itemCount, isReady, addItem, updateQuantity, removeItem],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider.");
  return context;
}
