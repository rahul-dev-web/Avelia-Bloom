"use client";

import Link from "next/link";
import { catalogueProducts, formatPrice } from "../lib/catalogue";
import { useCart } from "./cart-provider";
import styles from "./checkout-page.module.css";

export function CheckoutPage() {
  const { lines, isReady } = useCart();
  const rows = lines.map((line) => {
    const product = catalogueProducts.find((item) => item.id === line.productId && item.status === "active");
    const variant = product?.variants.find((item) => item.id === line.variantId);
    return { line, product, variant };
  });
  const subtotalPaise = rows.reduce((total, row) => total + (row.variant?.pricePaise ?? 0) * row.line.quantity, 0);
  const catalogueReady = rows.length > 0 && rows.every(({ line, product, variant }) =>
    Boolean(
      product &&
      variant &&
      variant.pricePaise !== null &&
      variant.inventoryQuantity !== 0 &&
      (variant.inventoryStatus === "in_stock" || variant.inventoryStatus === "made_to_order") &&
      (variant.inventoryQuantity === null || line.quantity <= variant.inventoryQuantity),
    ),
  );

  return (
    <main className={styles.page}>
      <div className="page-width">
        <div className={styles.heading}>
          <p className="eyebrow">Almost yours</p>
          <h1>Guest checkout</h1>
          <p>Enter delivery details at checkout. No account is required for the planned first release.</p>
        </div>

        {!isReady ? <p aria-live="polite">Restoring your bag…</p> : null}
        {isReady && rows.length === 0 ? (
          <section className={styles.empty}>
            <h2>Your bag is empty.</h2>
            <p>Add an approved design before starting checkout.</p>
            <Link className="button button-dark" href="/shop">Explore the shop</Link>
          </section>
        ) : null}

        {isReady && rows.length > 0 ? (
          <div className={styles.columns}>
            <section className={styles.panel}>
              <h2>Delivery details</h2>
              <p className={styles.status}>
                Checkout is in preparation mode. The secure order service, server-side price/stock checks, shipping rules and verified UPI details are not connected yet. This form is disabled and does not collect or send personal information.
              </p>
              <fieldset className={styles.disabledFields} disabled aria-describedby="checkout-status">
                <div className={styles.fields}>
                  <label className={styles.field}>Full name<input autoComplete="name" name="name" /></label>
                  <label className={styles.field}>Phone number<input autoComplete="tel" name="phone" inputMode="tel" /></label>
                  <label className={styles.field}>Email address<input autoComplete="email" name="email" type="email" /></label>
                  <label className={styles.field}>PIN code<input autoComplete="postal-code" name="pincode" inputMode="numeric" /></label>
                  <label className={styles.field + " " + styles.fieldWide}>Address line 1<input autoComplete="address-line1" name="addressLine1" /></label>
                  <label className={styles.field + " " + styles.fieldWide}>Address line 2 (optional)<input autoComplete="address-line2" name="addressLine2" /></label>
                  <label className={styles.field}>City<input autoComplete="address-level2" name="city" /></label>
                  <label className={styles.field}>State<input autoComplete="address-level1" name="state" /></label>
                  <label className={styles.field + " " + styles.fieldWide}>Delivery notes (optional)<textarea name="deliveryNotes" /></label>
                </div>
              </fieldset>
              <p id="checkout-status" className={styles.summaryNote}>Order placement and UPI payment will be enabled only after the backend and business payment details are verified.</p>
              <button className={styles.submit} type="button" disabled>Place order — not available yet</button>
            </section>

            <aside className={styles.panel} aria-label="Checkout order summary">
              <h2>Your order</h2>
              {rows.map(({ line, product, variant }) => (
                <div className={styles.summaryRow} key={line.productId + ":" + line.variantId}>
                  <span>{product?.name ?? "Unavailable product"} · {variant?.label ?? "Unavailable"} × {line.quantity}</span>
                  <strong>{variant?.pricePaise === null || !variant ? "To confirm" : formatPrice(variant.pricePaise * line.quantity)}</strong>
                </div>
              ))}
              <div className={styles.summaryRow}><span>Subtotal</span><strong>{catalogueReady ? formatPrice(subtotalPaise) : "To be confirmed"}</strong></div>
              <div className={styles.summaryRow}><span>Shipping</span><strong>Not calculated</strong></div>
              <p className={styles.summaryNote}>No shipping threshold, delivery charge or ETA has been assumed. The final amount must be calculated and returned by the server.</p>
              <p className={styles.summaryNote}>UPI ID and QR will be displayed here only after the owner supplies and verifies the exact payment details.</p>
              <Link className={styles.back} href="/cart">Return to your bag</Link>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
