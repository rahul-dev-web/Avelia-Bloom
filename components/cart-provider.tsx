"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore, type ReactNode } from "react";
import type { CatalogueProduct } from "../lib/catalogue";
import { CART_STORAGE_KEY, MAX_CART_LINE_QUANTITY, parseCartLines, type CartLine } from "../lib/cart";

interface CartContextValue {
  lines: CartLine[];
  itemCount: number;
  isReady: boolean;
  addItem: (productId: string, variantId: string, quantity: number) => boolean;
  updateQuantity: (productId: string, variantId: string, quantity: number) => void;
  removeItem: (productId: string, variantId: string) => void;
}

interface CartSnapshot {
  lines: CartLine[];
  isReady: boolean;
}

const serverSnapshot: CartSnapshot = { lines: [], isReady: false };
let snapshot: CartSnapshot = serverSnapshot;
let hasLoadedStorage = false;
const subscribers = new Set<() => void>();

function loadCartFromStorage() {
  let lines: CartLine[] = [];
  try {
    const stored = window.localStorage.getItem(CART_STORAGE_KEY);
    if (stored) lines = parseCartLines(JSON.parse(stored) as unknown);
  } catch {
    lines = [];
  }
  snapshot = { lines, isReady: true };
  hasLoadedStorage = true;
}

function notifySubscribers() {
  subscribers.forEach((notify) => notify());
}

function handleStorage(event: StorageEvent) {
  if (event.key !== null && event.key !== CART_STORAGE_KEY) return;
  let lines: CartLine[] = [];
  try {
    const stored = event.key === null ? null : event.newValue;
    if (stored) lines = parseCartLines(JSON.parse(stored) as unknown);
  } catch {
    lines = [];
  }
  snapshot = { lines, isReady: true };
  hasLoadedStorage = true;
  notifySubscribers();
}

function subscribe(notify: () => void) {
  subscribers.add(notify);
  if (typeof window !== "undefined") {
    if (!hasLoadedStorage) loadCartFromStorage();
    window.addEventListener("storage", handleStorage);
    notify();
  }
  return () => {
    subscribers.delete(notify);
    if (typeof window !== "undefined" && subscribers.size === 0) {
      window.removeEventListener("storage", handleStorage);
    }
  };
}

function getSnapshot() {
  return snapshot;
}

function getServerSnapshot() {
  return serverSnapshot;
}

function publishLines(lines: CartLine[]) {
  snapshot = { lines, isReady: true };
  if (typeof window !== "undefined") {
    try {
      window.localStorage.setItem(CART_STORAGE_KEY, JSON.stringify(lines));
    } catch {
      // The cart remains usable for this tab when browser storage is unavailable.
    }
  }
  notifySubscribers();
}

export function CartProvider({ children, products }: { children: ReactNode; products: CatalogueProduct[] }) {
  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
  const findSellableVariant = useCallback((productId: string, variantId: string) => {
    const product = products.find((item) => item.id === productId && item.status === "active");
    const variant = product?.variants.find((item) => item.id === variantId);
    if (
      !product || !variant || variant.pricePaise === null ||
      !Number.isSafeInteger(variant.pricePaise) || variant.pricePaise < 0 ||
      variant.inventoryQuantity === 0 ||
      (variant.inventoryStatus !== "in_stock" && variant.inventoryStatus !== "made_to_order")
    ) return null;
    return { product, variant };
  }, [products]);

  const current = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const addItem = useCallback((productId: string, variantId: string, quantity: number) => {
    const sellable = findSellableVariant(productId, variantId);
    if (!sellable || !Number.isInteger(quantity) || quantity < 1) return false;

    const existing = snapshot.lines.find((line) => line.productId === productId && line.variantId === variantId);
    const requested = Math.min(MAX_CART_LINE_QUANTITY, (existing?.quantity ?? 0) + quantity);
    const nextQuantity = sellable.variant.inventoryQuantity === null
      ? requested
      : Math.min(requested, sellable.variant.inventoryQuantity);
    if (nextQuantity < 1) return false;

    if (existing) {
      publishLines(snapshot.lines.map((line) =>
        line.productId === productId && line.variantId === variantId
          ? { ...line, quantity: nextQuantity }
          : line,
      ));
    } else {
      publishLines([...snapshot.lines, { productId, variantId, quantity: nextQuantity }]);
    }
    return true;
  }, []);

  const updateQuantity = useCallback((productId: string, variantId: string, quantity: number) => {
    if (quantity <= 0) {
      publishLines(snapshot.lines.filter(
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
    publishLines(snapshot.lines.map((line) =>
      line.productId === productId && line.variantId === variantId
        ? { ...line, quantity: nextQuantity }
        : line,
    ));
  }, []);

  const removeItem = useCallback((productId: string, variantId: string) => {
    publishLines(snapshot.lines.filter(
      (line) => line.productId !== productId || line.variantId !== variantId,
    ));
  }, []);

  const itemCount = useMemo(
    () => current.lines.reduce((total, line) => total + line.quantity, 0),
    [current.lines],
  );

  const value = useMemo(
    () => ({
      lines: current.lines,
      itemCount,
      isReady: current.isReady,
      addItem,
      updateQuantity,
      removeItem,
    }),
    [current.lines, current.isReady, itemCount, addItem, updateQuantity, removeItem],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function useCart() {
  const context = useContext(CartContext);
  if (!context) throw new Error("useCart must be used inside CartProvider.");
  return context;
}
