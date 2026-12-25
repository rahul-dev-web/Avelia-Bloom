"use client";

import Link from "next/link";
import { useState, type FormEvent } from "react";
import { formatPrice } from "../lib/catalogue";
import { useCart } from "./cart-provider";
import styles from "./checkout-page.module.css";
import { RazorpayPayButton } from "./razorpay-pay-button";
import { getCheckoutAmountBreakdown } from "../lib/checkout-summary.mjs";

type CheckoutResult = {
  orderNumber: string;
  orderStatus: string;
  paymentStatus: string;
  subtotalPaise: number;
  shippingPaise: number;
  shippingTotalPaise: number;
  taxableValuePaise: number;
  cgstPaise: number;
  sgstPaise: number;
  igstPaise: number;
  cessPaise: number;
  taxTotalPaise: number;
  documentType: "payment_receipt" | "tax_invoice" | "bill_of_supply";
  totalPaise: number;
  currency: "INR";
  trackingToken: string;
};


const INDIAN_STATES = [
  { code: "01", name: "Jammu and Kashmir" }, { code: "02", name: "Himachal Pradesh" },
  { code: "03", name: "Punjab" }, { code: "04", name: "Chandigarh" },
  { code: "05", name: "Uttarakhand" }, { code: "06", name: "Haryana" },
  { code: "07", name: "Delhi" }, { code: "08", name: "Rajasthan" },
  { code: "09", name: "Uttar Pradesh" }, { code: "10", name: "Bihar" },
  { code: "11", name: "Sikkim" }, { code: "12", name: "Arunachal Pradesh" },
  { code: "13", name: "Nagaland" }, { code: "14", name: "Manipur" },
  { code: "15", name: "Mizoram" }, { code: "16", name: "Tripura" },
  { code: "17", name: "Meghalaya" }, { code: "18", name: "Assam" },
  { code: "19", name: "West Bengal" }, { code: "20", name: "Jharkhand" },
  { code: "21", name: "Odisha" }, { code: "22", name: "Chhattisgarh" },
  { code: "23", name: "Madhya Pradesh" }, { code: "24", name: "Gujarat" },
  { code: "26", name: "Dadra and Nagar Haveli and Daman and Diu" },
  { code: "27", name: "Maharashtra" }, { code: "29", name: "Karnataka" },
  { code: "30", name: "Goa" }, { code: "31", name: "Lakshadweep" },
  { code: "32", name: "Kerala" }, { code: "33", name: "Tamil Nadu" },
  { code: "34", name: "Puducherry" }, { code: "35", name: "Andaman and Nicobar Islands" },
  { code: "36", name: "Telangana" }, { code: "37", name: "Andhra Pradesh" },
  { code: "38", name: "Ladakh" }, { code: "97", name: "Other Territory" },
] as const;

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
    case "PAYMENT_SETUP_REQUIRED": return "Secure payment processing is not configured yet. No order was placed.";
    case "GST_PRODUCT_CLASSIFICATION_REQUIRED": return "A product is missing its CA-approved HSN or GST rate. No order was created.";
    case "GST_PRODUCT_HSN_REQUIRED": return "A product is missing its HSN code. No order was created.";
    case "GST_SHIPPING_TREATMENT_REQUIRED": return "Shipping tax treatment is awaiting CA confirmation. No order was created.";
    case "GST_SHIPPING_CLASSIFICATION_REQUIRED": return "Shipping HSN/SAC or GST rate is missing. No order was created.";
    case "GST_SETUP_REQUIRED": return "The store tax configuration is incomplete. No order was created.";
    case "GST_COMPLIANCE_CONFIRMATION_REQUIRED": return "The store is waiting for CA confirmation of tax compliance settings. No order was created.";
    case "INVALID_BILLING_ADDRESS": return "Check the billing address and billing state details.";
    case "INVALID_BUYER_GSTIN": return "Check that the buyer GSTIN is valid and matches the billing registration state."
    case "GST_E_INVOICE_REQUIRED": return "The store requires an IRN / e-invoice integration before accepting GST-invoiced orders.";
    case "GST_REVERSE_CHARGE_UNSUPPORTED": return "This order requires a reverse-charge workflow that has not been enabled. Contact the store owner.";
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
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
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
    Boolean(product && variant && Number.isSafeInteger(variant.pricePaise) && variant.pricePaise !== null && variant.pricePaise >= 0 &&
      variant.inventoryQuantity !== 0 && variant.inventoryStatus !== "out_of_stock" &&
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
        state: INDIAN_STATES.find((item) => item.code === String(formData.get("stateCode") ?? ""))?.name ?? "",
        pincode: String(formData.get("pincode") ?? ""),
      },
      billingAddress: billingSameAsShipping ? null : {
        line1: String(formData.get("billingAddressLine1") ?? ""),
        line2: String(formData.get("billingAddressLine2") ?? ""),
        city: String(formData.get("billingCity") ?? ""),
        state: INDIAN_STATES.find((item) => item.code === String(formData.get("billingStateCode") ?? ""))?.name ?? "",
        stateCode: String(formData.get("billingStateCode") ?? ""),
        pincode: String(formData.get("billingPincode") ?? ""),
      },
      customerNote: String(formData.get("deliveryNotes") ?? ""),
      whatsappOptIn: formData.get("whatsappConsent") === "on",
      buyerGstin: String(formData.get("buyerGstin") ?? "").trim().toUpperCase(),
      placeOfSupplyStateCode: String(formData.get("stateCode") ?? ""),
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
      try {
        sessionStorage.removeItem("avelia-checkout-idempotency-v1");
      } catch {
        // The order is already recorded; browser storage cleanup is best effort.
      }
      lines.forEach((line) => removeItem(line.productId, line.variantId));
    } catch (cause) {
      setError(cause instanceof TypeError
        ? "We could not reach secure checkout. Your entered details are still on this page; check your connection and retry."
        : cause instanceof Error ? cause.message : "Checkout could not be completed. Your entered details are still on this page.");
    } finally {
      setBusy(false);
    }
  }

  function markInvalidField(event: FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (!(target instanceof HTMLElement)) return;
    target.setAttribute("aria-invalid", "true");
    const fieldLabel = target.closest("label")?.textContent?.trim().replace(/\\s+/g, " ");
    setError(`${fieldLabel || "This field"} needs attention. Check the highlighted field and try again.`);
  }

  function handleFormInput(event: FormEvent<HTMLFormElement>) {
    const target = event.target;
    if (target instanceof HTMLElement) target.removeAttribute("aria-invalid");
    if (error) setError("");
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
            <div className={styles.summaryRow}><span>{result.documentType === "tax_invoice" ? "Taxable items value" : "Subtotal"}</span><strong>{formatPrice(result.subtotalPaise)}</strong></div>
            <div className={styles.summaryRow}><span>Shipping</span><strong>{formatPrice(result.shippingPaise)}</strong></div>
            {result.documentType === "tax_invoice" && result.cgstPaise > 0 ? <div className={styles.summaryRow}><span>CGST</span><strong>{formatPrice(result.cgstPaise)}</strong></div> : null}
            {result.documentType === "tax_invoice" && result.sgstPaise > 0 ? <div className={styles.summaryRow}><span>SGST</span><strong>{formatPrice(result.sgstPaise)}</strong></div> : null}
            {result.documentType === "tax_invoice" && result.igstPaise > 0 ? <div className={styles.summaryRow}><span>IGST</span><strong>{formatPrice(result.igstPaise)}</strong></div> : null}
            {result.documentType === "tax_invoice" && result.taxTotalPaise > 0 ? <div className={styles.summaryRow}><span>GST / Cess (including applicable shipping tax)</span><strong>{formatPrice(result.taxTotalPaise)}</strong></div> : null}
            <div className={styles.summaryRow + " " + styles.amountTotal}><span>Total to pay</span><strong>{formatPrice(result.totalPaise)}</strong></div>
            {(() => {
              const amounts = getCheckoutAmountBreakdown(result);
              return !amounts.taxPartsReconcile || !amounts.totalReconciles
                ? <p className={styles.error} role="status">The amount breakdown needs review. Use the secure order status page before proceeding to payment.</p>
                : null;
            })()}
            <div className={styles.paymentBox}>
              <h3>Secure online payment</h3>
              <RazorpayPayButton trackingToken={result.trackingToken} />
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
              <p className={styles.status}>The server ignores browser-submitted prices and totals. It rechecks products, inventory, shipping and any configured tax treatment. GSTIN is optional for personal orders; enter it only when purchasing as a registered business.</p>
              {error ? <p className={styles.error} role="alert" aria-live="assertive">{error}</p> : null}
              <form onSubmit={submitCheckout} onInvalidCapture={markInvalidField} onInput={handleFormInput}>
                <fieldset className={styles.fields} disabled={busy}>
                  <label className={styles.field}>Full name<input autoComplete="name" name="name" minLength={2} maxLength={100} required /></label>
                  <label className={styles.field}>Phone number<input autoComplete="tel" name="phone" inputMode="tel" pattern="[6-9][0-9]{9}" minLength={10} maxLength={10} placeholder="10-digit mobile number" aria-describedby="checkout-phone-help" required /><small className={styles.fieldHint} id="checkout-phone-help">Enter a 10-digit Indian mobile number starting with 6, 7, 8 or 9.</small></label>
                  <label className={styles.field}>Email address (optional)<input autoComplete="email" name="email" type="email" maxLength={254} /></label>
                  <label className={styles.field}>GSTIN (optional, for business invoices)<input name="buyerGstin" autoCapitalize="characters" maxLength={15} pattern="[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]" placeholder="Leave blank for personal purchase" aria-describedby="checkout-gstin-help" /><small className={styles.fieldHint} id="checkout-gstin-help">Enter the 15-character GSTIN only for a registered business purchase.</small></label>
                  <label className={styles.field}>PIN code<input autoComplete="postal-code" name="pincode" inputMode="numeric" pattern="[1-9][0-9]{5}" minLength={6} maxLength={6} aria-describedby="checkout-pincode-help" required /><small className={styles.fieldHint} id="checkout-pincode-help">Enter the six-digit delivery PIN. Serviceability is checked by the server.</small></label>
                  <label className={styles.field + " " + styles.fieldWide}>Address line 1<input autoComplete="address-line1" name="addressLine1" minLength={4} maxLength={160} required /></label>
                  <label className={styles.field + " " + styles.fieldWide}>Address line 2 (optional)<input autoComplete="address-line2" name="addressLine2" maxLength={160} /></label>
                  <label className={styles.field}>City<input autoComplete="address-level2" name="city" minLength={2} maxLength={80} required /></label>
                  <label className={styles.field}>State / Union Territory<select name="stateCode" autoComplete="address-level1" defaultValue="" required><option value="" disabled>Select delivery state</option>{INDIAN_STATES.map((item)=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
                  <label className={styles.consent + " " + styles.fieldWide}><input type="checkbox" checked={billingSameAsShipping} onChange={(event)=>setBillingSameAsShipping(event.target.checked)} /> <span>Billing address is same as shipping address</span></label>
                  {!billingSameAsShipping ? <>
                    <h3 className={styles.fieldWide}>Billing address for invoice</h3>
                    <label className={styles.field + " " + styles.fieldWide}>Billing address line 1<input name="billingAddressLine1" minLength={4} maxLength={160} required /></label>
                    <label className={styles.field + " " + styles.fieldWide}>Billing address line 2 (optional)<input name="billingAddressLine2" maxLength={160} /></label>
                    <label className={styles.field}>Billing city<input name="billingCity" minLength={2} maxLength={80} required /></label>
                    <label className={styles.field}>Billing PIN<input name="billingPincode" inputMode="numeric" pattern="[1-9][0-9]{5}" minLength={6} maxLength={6} required /></label>
                    <label className={styles.field + " " + styles.fieldWide}>Billing state<select name="billingStateCode" defaultValue="" required><option value="" disabled>Select billing state</option>{INDIAN_STATES.map((item)=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
                  </> : null}
                  <label className={styles.field + " " + styles.fieldWide}>Delivery notes (optional)<textarea name="deliveryNotes" maxLength={500} /></label>
                  <label className={styles.consent}><input type="checkbox" name="whatsappConsent" /> <span>Send me WhatsApp updates about this order (order received, payment confirmation and shipping). No promotional messages. Reply STOP any time to opt out.</span></label>
                </fieldset>
                <p className={styles.summaryNote}>Order placement is available only if this PIN has an active owner-approved serviceability rule. Razorpay payment starts after the order is recorded.</p>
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
              <div className={styles.summaryRow}><span>Items subtotal</span><strong>{catalogueReady ? formatPrice(subtotalPaise) : "To be confirmed"}</strong></div>
              <div className={styles.summaryRow}><span>Shipping</span><strong>Validated using delivery PIN</strong></div>
              <div className={styles.summaryRow}><span>Taxes</span><strong>Calculated if applicable</strong></div>
              <div className={styles.summaryRow + " " + styles.amountTotal}><span>Total payable</span><strong>Confirmed by server</strong></div>
              <p className={styles.summaryNote}>Shipping and applicable taxes are not included in the indicative items subtotal. The database validates the PIN and computes the final payable amount before payment; this summary is not a quote or payment instruction.</p>
              <Link className={styles.back} href="/cart">Return to your bag</Link>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
