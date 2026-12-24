"use client";

import Image from "next/image";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatPrice } from "../lib/catalogue";
import { useCart } from "./cart-provider";
import styles from "./checkout-page.module.css";

type CheckoutResult = {
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  subtotalPaise: number;
  shippingPaise: number;
  totalPaise: number;
  currency: "INR";
  paymentReference: string;
  upiPayeeName: string;
  upiId: string;
  upiQrUrl: string | null;
  trackingToken: string;
};

async function fingerprint(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest)).map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function getIdempotencyKey(payload: unknown) {
  const digest = await fingerprint(JSON.stringify(payload));
  const keyName = "avelia-checkout-idempotency-v1";
  try {
    const saved = sessionStorage.getItem(keyName);
    if (saved) {
      const parsed = JSON.parse(saved) as { digest?: string; key?: string };
      if (parsed.digest === digest && parsed.key && /^[0-9a-f-]{36}$/i.test(parsed.key)) return parsed.key;
    }
    const key = crypto.randomUUID();
    sessionStorage.setItem(keyName, JSON.stringify({ digest, key }));
    return key;
  } catch {
    return crypto.randomUUID();
  }
}

function checkoutError(code: string | undefined, fallback: string) {
  switch (code) {
    case "CHECKOUT_SETUP_REQUIRED": return "Secure checkout is not activated yet. No order was created.";
    case "PAYMENT_SETUP_REQUIRED": return "The owner has not enabled a verified UPI payment profile yet. No order was created.";
    case "PIN_NOT_SERVICEABLE": return "This PIN code is not serviceable under the current shipping rules. No order was created.";
    case "OUT_OF_STOCK": return "Stock changed before checkout. Review your bag and try again.";
    case "ITEM_UNAVAILABLE": return "One or more products are no longer published or available.";
    case "RATE_LIMITED": return "Too many checkout attempts. Wait before retrying.";
    case "IDEMPOTENCY_CONFLICT": return "The saved checkout request differs from the earlier attempt. Review your details and retry.";
    default: return fallback;
  }
}

export function CheckoutPage() {
  const { lines, isReady, products, removeItem } = useCart();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [result, setResult] = useState<CheckoutResult | null>(null);
  const rows = lines.map((line) => {
    const product = products.find((item) => item.id === line.productId && item.status === "active");
    const variant = product?.variants.find((item) => item.id === line.variantId);
    return { line, product, variant };
  });
  const subtotalPaise = rows.reduce((total, row) => total + (row.variant?.pricePaise ?? 0) * row.line.quantity, 0);
  const catalogueReady = rows.length > 0 && rows.every(({ line, product, variant }) =>
    Boolean(product && variant && variant.pricePaise !== null && variant.inventoryQuantity !== 0 &&
      (variant.inventoryStatus === "in_stock" || variant.inventoryStatus === "made_to_order") &&
      (variant.inventoryQuantity === null || line.quantity <= variant.inventoryQuantity)),
  );

  async function submitCheckout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || rows.length === 0) return;
    setBusy(true);
    setError("");
    const formData = new FormData(event.currentTarget);
    const payload = {
      items: lines.map((line) => ({ productId: line.productId, variantId: line.variantId, quantity: line.quantity })),
      customer: {
        name: String(formData.get("name") ?? ""),
        phone: String(formData.get("phone") ?? ""),
        email: String(formData.get("email") ?? ""),
      },
      shippingAddress: {
        line1: String(formData.get("addressLine1") ?? ""),
        line2: String(formData.get("addressLine2") ?? ""),
        city: String(formData.get("city") ?? ""),
        state: String(formData.get("state") ?? ""),
        pincode: String(formData.get("pincode") ?? ""),
      },
      customerNote: String(formData.get("deliveryNotes") ?? ""),
      whatsappOptIn: formData.get("whatsappConsent") === "on",
    };
    try {
      const idempotencyKey = await getIdempotencyKey(payload);
      const response = await fetch("/api/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json", "Idempotency-Key": idempotencyKey },
        body: JSON.stringify({ ...payload, idempotencyKey }),
      });
      const body = await response.json() as Partial<CheckoutResult> & { error?: string; code?: string };
      if (!response.ok) throw new Error(checkoutError(body.code, body.error ?? "Checkout could not be completed."));
      if (!body.orderNumber || !body.trackingToken || typeof body.totalPaise !== "number") {
        throw new Error("The checkout response could not be verified. Contact Avelia before making any payment.");
      }
      const success = body as CheckoutResult;
      setResult(success);
      lines.forEach((line) => removeItem(line.productId, line.variantId));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Checkout could not be completed.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className="page-width">
        <div className={styles.heading}>
          <p className="eyebrow">Almost yours</p>
          <h1>{result ? "Your order is recorded." : "Guest checkout"}</h1>
          <p>{result ? "Your order is pending payment verification. Save the secure tracking link below." : "Enter delivery details. The server will validate stock, current prices and the PIN shipping rule before it creates an order."}</p>
        </div>

        {!isReady ? <p aria-live="polite">Restoring your bag…</p> : null}
        {result ? (
          <section className={styles.success} aria-labelledby="checkout-success-title">
            <p className="eyebrow">Order {result.orderNumber}</p>
            <h2 id="checkout-success-title">Payment pending</h2>
            <p>Your order has been created with a pending payment state. Do not transfer money to any payee other than the details shown here.</p>
            <div className={styles.summaryRow}><span>Subtotal</span><strong>{formatPrice(result.subtotalPaise)}</strong></div>
            <div className={styles.summaryRow}><span>Shipping</span><strong>{formatPrice(result.shippingPaise)}</strong></div>
            <div className={styles.summaryRow}><span>Total to pay</span><strong>{formatPrice(result.totalPaise)}</strong></div>
            <div className={styles.paymentBox}>
              <h3>Manual UPI payment</h3>
              <p>Payee: <strong>{result.upiPayeeName}</strong></p>
              <p>UPI ID: <strong>{result.upiId}</strong></p>
              <p>Payment reference: <strong>{result.paymentReference}</strong></p>
              {result.upiQrUrl ? <Image className={styles.qr} src={result.upiQrUrl} alt="Avelia Bloom verified UPI payment QR code" width={220} height={220} unoptimized /> : null}
              <p className={styles.summaryNote}>After sending payment, submit your UTR on the secure order status page. The order will remain unpaid until an admin verifies the transaction.</p>
            </div>
            <Link className="button button-dark" href={"/order/" + result.trackingToken}>Open secure order status</Link>
            <p className={styles.summaryNote}>Keep this secure link private. Anyone with the link can see the limited order status for this order.</p>
          </section>
        ) : null}

        {isReady && !result && rows.length === 0 ? (
          <section className={styles.empty}>
            <h2>Your bag is empty.</h2>
            <p>Add an approved design before starting checkout.</p>
            <Link className="button button-dark" href="/shop">Explore the shop</Link>
          </section>
        ) : null}

        {isReady && !result && rows.length > 0 ? (
          <div className={styles.columns}>
            <section className={styles.panel}>
              <h2>Delivery details</h2>
              <p className={styles.status}>The server ignores browser-submitted prices and totals. It rechecks active products, variants, inventory and the PIN shipping rule in one database transaction.</p>
              {error ? <p className={styles.error} role="alert">{error}</p> : null}
              <form onSubmit={submitCheckout}>
                <fieldset className={styles.fields} disabled={busy}>
                  <label className={styles.field}>Full name<input autoComplete="name" name="name" minLength={2} maxLength={100} required /></label>
                  <label className={styles.field}>Phone number<input autoComplete="tel" name="phone" inputMode="tel" pattern="[6-9][0-9]{9}" minLength={10} maxLength={10} placeholder="10-digit mobile number" required /></label>
                  <label className={styles.field}>Email address (optional)<input autoComplete="email" name="email" type="email" maxLength={254} /></label>
                  <label className={styles.field}>PIN code<input autoComplete="postal-code" name="pincode" inputMode="numeric" pattern="[1-9][0-9]{5}" minLength={6} maxLength={6} required /></label>
                  <label className={styles.field + " " + styles.fieldWide}>Address line 1<input autoComplete="address-line1" name="addressLine1" minLength={4} maxLength={160} required /></label>
                  <label className={styles.field + " " + styles.fieldWide}>Address line 2 (optional)<input autoComplete="address-line2" name="addressLine2" maxLength={160} /></label>
                  <label className={styles.field}>City<input autoComplete="address-level2" name="city" minLength={2} maxLength={80} required /></label>
                  <label className={styles.field}>State<input autoComplete="address-level1" name="state" minLength={2} maxLength={80} required /></label>
                  <label className={styles.field + " " + styles.fieldWide}>Delivery notes (optional)<textarea name="deliveryNotes" maxLength={500} /></label>
                  <label className={styles.consent}><input type="checkbox" name="whatsappConsent" /> <span>Send me WhatsApp updates about this order (order received, payment confirmation and shipping). No promotional messages. Reply STOP any time to opt out.</span></label>
                </fieldset>
                <p className={styles.summaryNote}>Order placement is available only if this PIN has an active owner-approved serviceability rule and the store has a verified UPI profile.</p>
                <button className={styles.submit} type="submit" disabled={busy || !catalogueReady}>
                  {busy ? "Checking secure order details…" : catalogueReady ? "Place pending-payment order" : "Review unavailable items"}
                </button>
                {!catalogueReady ? <p className={styles.summaryNote}>One or more bag items are missing a published price or sellable stock state. The order cannot be placed yet.</p> : null}
              </form>
            </section>

            <aside className={styles.panel} aria-label="Checkout order summary">
              <h2>Your order</h2>
              {rows.map(({ line, product, variant }) => (
                <div className={styles.summaryRow} key={line.productId + ":" + line.variantId}>
                  <span>{product?.name ?? "Unavailable product"} · {variant?.label ?? "Unavailable"} × {line.quantity}</span>
                  <strong>{variant?.pricePaise === null || !variant ? "To confirm" : formatPrice(variant.pricePaise * line.quantity)}</strong>
                </div>
              ))}
              <div className={styles.summaryRow}><span>Indicative subtotal</span><strong>{catalogueReady ? formatPrice(subtotalPaise) : "To be confirmed"}</strong></div>
              <div className={styles.summaryRow}><span>Shipping</span><strong>Server calculated</strong></div>
              <p className={styles.summaryNote}>The final amount shown after submission is calculated by the database. The client summary is not a quote or payment instruction.</p>
              <Link className={styles.back} href="/cart">Return to your bag</Link>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
