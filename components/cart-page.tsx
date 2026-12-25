"use client";

import Image from "next/image";
import Link from "next/link";
import { formatPrice } from "../lib/catalogue";
import { useCart } from "./cart-provider";
import styles from "./cart-page.module.css";

function getLineReviewReason(product: { status: string } | undefined, variant: {
  pricePaise: number | null;
  inventoryQuantity: number | null;
  inventoryStatus: string;
} | undefined, quantity: number) {
  if (!product || !variant) return "This item is no longer published. Remove it before continuing.";
  if (variant.pricePaise === null || !Number.isSafeInteger(variant.pricePaise) || variant.pricePaise < 0) {
    return "The approved price is missing or invalid.";
  }
  if (variant.inventoryStatus === "out_of_stock" || variant.inventoryQuantity === 0) {
    return "This option is currently out of stock.";
  }
  if (variant.inventoryQuantity !== null && quantity > variant.inventoryQuantity) {
    return `Only ${variant.inventoryQuantity} available. Reduce the quantity to continue.`;
  }
  if (variant.inventoryStatus !== "in_stock" && variant.inventoryStatus !== "made_to_order") {
    return "Availability needs confirmation before checkout.";
  }
  return "";
}

export function CartPage() {
  const { lines, isReady, updateQuantity, removeItem, products } = useCart();

  const items = lines.map((line) => {
    const product = products.find((item) => item.id === line.productId && item.status === "active");
    const variant = product?.variants.find((item) => item.id === line.variantId);
    const media = variant?.media[0] ?? product?.media[0];
    const reviewReason = getLineReviewReason(product, variant, line.quantity);
    return { line, product, variant, media, reviewReason };
  });

  const canCheckout = items.length > 0 && items.every(({ reviewReason }) => reviewReason.length === 0);
  const subtotalPaise = items.reduce((total, { line, variant }) => {
    const price = variant?.pricePaise;
    return total + (price !== null && price !== undefined && Number.isSafeInteger(price) && price >= 0
      ? price * line.quantity
      : 0);
  }, 0);
  const needsReview = items.some(({ reviewReason }) => reviewReason.length > 0);

  return (
    <main className={styles.page}>
      <div className="page-width">
        <div className={styles.heading}>
          <p className="eyebrow">Your everyday edit</p>
          <h1>Your bag</h1>
          <p>Review your selected designs and quantities before moving to guest checkout.</p>
        </div>

        {!isReady ? <p aria-live="polite">Restoring your bag…</p> : null}
        {isReady && items.length === 0 ? (
          <section className={styles.empty}>
            <h2>Your bag is waiting.</h2>
            <p>There are no items in your bag yet. Approved products will appear in the shop once the catalogue is ready.</p>
            <Link className="button button-dark" href="/shop">Explore the shop</Link>
          </section>
        ) : null}

        {isReady && items.length > 0 ? (
          <div className={styles.content}>
            <section className={styles.items} aria-label="Items in your bag">
              {items.map(({ line, product, variant, media, reviewReason }) => (
                <article className={styles.item} key={line.productId + ":" + line.variantId}>
                  <div className={styles.image}>
                    {media ? <Image src={media.src} alt={media.alt} fill sizes="112px" /> : <div className={styles.imagePlaceholder}>Product image pending</div>}
                  </div>
                  <div className={styles.details}>
                    <h2>{product?.name ?? "Unavailable product"}</h2>
                    <p>{variant?.label ?? "This item is no longer available."}</p>
                    <p className={styles.price}>{variant?.pricePaise === null || !variant ? "Price to be confirmed" : formatPrice(variant.pricePaise)}</p>
                    {product && variant ? (
                      <div className={styles.quantity} role="group" aria-label={"Change quantity for " + product.name}>
                        <button
                          type="button"
                          disabled={line.quantity <= 1}
                          onClick={() => updateQuantity(line.productId, line.variantId, line.quantity - 1)}
                          aria-label={"Decrease quantity for " + product.name}
                        >−</button>
                        <output aria-live="polite" aria-label={"Quantity for " + product.name}>{line.quantity}</output>
                        <button
                          type="button"
                          disabled={variant.inventoryQuantity !== null && line.quantity >= variant.inventoryQuantity}
                          onClick={() => updateQuantity(line.productId, line.variantId, line.quantity + 1)}
                          aria-label={"Increase quantity for " + product.name}
                        >+</button>
                      </div>
                    ) : null}
                    {reviewReason ? <p className={styles.itemAlert} role="status">{reviewReason}</p> : null}
                    <button className={styles.remove} type="button" onClick={() => removeItem(line.productId, line.variantId)}>Remove</button>
                  </div>
                  <div className={styles.lineTotal}>
                    {variant?.pricePaise === null || !variant ? "—" : formatPrice(variant.pricePaise * line.quantity)}
                  </div>
                </article>
              ))}
            </section>

            <aside className={styles.summary} aria-label="Order summary">
              <h2>Order summary</h2>
              <div className={styles.summaryRow}><span>Items subtotal</span><strong>{needsReview ? "To be confirmed" : formatPrice(subtotalPaise)}</strong></div>
              <div className={styles.summaryRow}><span>Shipping</span><strong>Validated at checkout</strong></div>
              <div className={styles.summaryRow}><span>Taxes</span><strong>Calculated if applicable</strong></div>
              <div className={styles.summaryRow + " " + styles.totalRow}><span>Total payable</span><strong>Confirmed by server</strong></div>
              <p className={styles.note}>The subtotal uses approved catalogue prices only. Shipping is checked against the delivery PIN, and any applicable taxes are calculated by the server before payment. Neither is included in this indicative subtotal.</p>
              {canCheckout ? (
                <Link className={"button button-dark " + styles.checkout} href="/checkout">Continue to checkout</Link>
              ) : (
                <button className={styles.checkoutDisabled} type="button" disabled>Checkout unavailable</button>
              )}
              {needsReview ? <p className={styles.alert} role="status">One or more bag items need catalogue or inventory review before checkout. You can reduce quantities or remove unavailable items.</p> : null}
              <Link className={styles.continue} href="/shop">Continue shopping</Link>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
