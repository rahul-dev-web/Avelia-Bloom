"use client";

import Image from "next/image";
import Link from "next/link";
import { catalogueProducts, formatPrice } from "../lib/catalogue";
import { useCart } from "./cart-provider";
import styles from "./cart-page.module.css";

export function CartPage() {
  const { lines, isReady, updateQuantity, removeItem } = useCart();

  const items = lines.map((line) => {
    const product = catalogueProducts.find((item) => item.id === line.productId && item.status === "active");
    const variant = product?.variants.find((item) => item.id === line.variantId);
    const media = variant?.media[0] ?? product?.media[0];
    return { line, product, variant, media };
  });

  const canCheckout = items.length > 0 && items.every(({ line, product, variant }) =>
    Boolean(
      product &&
      variant &&
      variant.pricePaise !== null &&
      variant.pricePaise >= 0 &&
      variant.inventoryQuantity !== 0 &&
      (variant.inventoryStatus === "in_stock" || variant.inventoryStatus === "made_to_order") &&
      (variant.inventoryQuantity === null || line.quantity <= variant.inventoryQuantity),
    ),
  );

  const subtotalPaise = items.reduce((total, { line, variant }) =>
    total + (variant?.pricePaise ?? 0) * line.quantity, 0,
  );
  const needsReview = items.some(({ product, variant, line }) =>
    !product ||
    !variant ||
    variant.pricePaise === null ||
    variant.inventoryQuantity === 0 ||
    (variant.inventoryQuantity !== null && line.quantity > variant.inventoryQuantity),
  );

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
              {items.map(({ line, product, variant, media }) => (
                <article className={styles.item} key={line.productId + ":" + line.variantId}>
                  <div className={styles.image}>
                    {media ? <Image src={media.src} alt={media.alt} fill sizes="112px" /> : <div className={styles.imagePlaceholder}>Product image pending</div>}
                  </div>
                  <div className={styles.details}>
                    <h2>{product?.name ?? "Unavailable product"}</h2>
                    <p>{variant?.label ?? "This item is no longer available."}</p>
                    <p className={styles.price}>{variant?.pricePaise === null || !variant ? "Price to be confirmed" : formatPrice(variant.pricePaise)}</p>
                    {product && variant ? (
                      <>
                        <div className={styles.quantity} aria-label="Change quantity">
                          <button
                            type="button"
                            disabled={line.quantity <= 1}
                            onClick={() => updateQuantity(line.productId, line.variantId, line.quantity - 1)}
                            aria-label={"Decrease quantity for " + product.name}
                          >−</button>
                          <output aria-live="polite">{line.quantity}</output>
                          <button
                            type="button"
                            disabled={variant.inventoryQuantity !== null && line.quantity >= variant.inventoryQuantity}
                            onClick={() => updateQuantity(line.productId, line.variantId, line.quantity + 1)}
                            aria-label={"Increase quantity for " + product.name}
                          >+</button>
                        </div>
                        <br />
                      </>
                    ) : null}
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
              <div className={styles.summaryRow}><span>Subtotal</span><strong>{needsReview ? "To be confirmed" : formatPrice(subtotalPaise)}</strong></div>
              <div className={styles.summaryRow}><span>Shipping</span><strong>Calculated after setup</strong></div>
              <p className={styles.note}>The displayed subtotal uses the currently approved catalogue price only. Server-side checkout must revalidate every price, stock level and shipping rule.</p>
              {canCheckout ? (
                <Link className={"button button-dark " + styles.checkout} href="/checkout">Continue to checkout</Link>
              ) : (
                <button className={styles.checkoutDisabled} type="button" disabled>Checkout unavailable</button>
              )}
              {needsReview ? <p className={styles.alert}>One or more bag items need catalogue or inventory review before checkout.</p> : null}
              <Link className={styles.continue} href="/shop">Continue shopping</Link>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
