"use client";

import { useRef, type MouseEvent } from "react";
import Link from "next/link";
import { useCart } from "./cart-provider";
import { formatPrice } from "../lib/catalogue";

export function CartHeaderLink({ mobile = false }: { mobile?: boolean }) {
  const drawerRef = useRef<HTMLDialogElement>(null);
  const { itemCount, isReady, lines, products, removeItem } = useCart();
  const count = isReady ? itemCount : null;
  const rows = lines.map((line) => {
    const product = products.find((item) => item.id === line.productId);
    const variant = product?.variants.find((item) => item.id === line.variantId);
    return { line, product, variant };
  });
  const subtotal = rows.reduce((sum, row) => sum + (row.variant?.pricePaise ?? 0) * row.line.quantity, 0);

  function closeOnBackdrop(event: MouseEvent<HTMLDialogElement>) {
    if (event.target === event.currentTarget) drawerRef.current?.close();
  }

  return (
    <>
      <button type="button" className={mobile ? "cart-drawer-trigger cart-drawer-trigger-mobile" : "cart-header-link cart-drawer-trigger"}
        onClick={() => drawerRef.current?.showModal()}
        aria-label={count === null ? "Open shopping bag" : `Open shopping bag, ${count} items`}>
        Bag{count === null ? "" : ` (${count})`}
      </button>
      <dialog ref={drawerRef} className="cart-drawer" onClick={closeOnBackdrop} aria-label="Shopping bag">
        <section className="cart-drawer-panel">
          <header className="cart-drawer-header">
            <div><p className="eyebrow">Your everyday edit</p><h2>Your bag ({itemCount})</h2></div>
            <button type="button" className="cart-drawer-close" onClick={() => drawerRef.current?.close()} aria-label="Close shopping bag">×</button>
          </header>
          {!isReady ? <p aria-live="polite">Your bag is loading…</p> : null}
          {isReady && rows.length === 0 ? <p className="cart-drawer-empty">Your bag is empty.</p> : null}
          <div className="cart-drawer-items">
            {rows.map(({line,product,variant}) => (
              <article className="cart-drawer-item" key={line.productId + ":" + line.variantId}>
                <div><strong>{product?.name ?? "Unavailable product"}</strong><span>{variant?.label ?? "Option unavailable"} · Qty {line.quantity}</span></div>
                <div className="cart-drawer-item-end">
                  <strong>{variant?.pricePaise == null ? "Price pending" : formatPrice(variant.pricePaise * line.quantity)}</strong>
                  <button type="button" onClick={() => removeItem(line.productId,line.variantId)}>Remove</button>
                </div>
              </article>
            ))}
          </div>
          {rows.length ? <div className="cart-drawer-total"><span>Items subtotal</span><strong>{formatPrice(subtotal)}</strong></div> : null}
          <div className="cart-drawer-actions">
            <Link href="/cart" onClick={() => drawerRef.current?.close()} className="button button-light">View bag</Link>
            <Link href="/checkout" onClick={() => drawerRef.current?.close()} className="button button-dark" aria-disabled={rows.length === 0}>Checkout</Link>
          </div>
        </section>
      </dialog>
    </>
  );
}
