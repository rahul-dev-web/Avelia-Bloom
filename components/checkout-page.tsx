"use client";

import Link from "next/link";
import { useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { formatPrice } from "../lib/catalogue";
import { useCart } from "./cart-provider";
import styles from "./checkout-page.module.css";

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
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [checkoutStep, setCheckoutStep] = useState(0);
  const [billingSameAsShipping, setBillingSameAsShipping] = useState(true);
  const [businessInvoice, setBusinessInvoice] = useState(false);
  const [postalMessage, setPostalMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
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
    if (!formRef.current?.checkValidity()) { formRef.current?.reportValidity(); return; }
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
      try {
        sessionStorage.removeItem("avelia-checkout-idempotency-v1");
      } catch {
        // The order is already recorded; browser storage cleanup is best effort.
      }
      lines.forEach((line) => removeItem(line.productId, line.variantId));
      router.replace("/order/" + encodeURIComponent(success.trackingToken));
    } catch (cause) {
      setError(cause instanceof TypeError
        ? "We could not reach secure checkout. Your entered details are still on this page; check your connection and retry."
        : cause instanceof Error ? cause.message : "Checkout could not be completed. Your entered details are still on this page.");
    } finally {
      setBusy(false);
    }
  }

  async function advanceCheckoutStep() {
    const panel = formRef.current?.querySelector<HTMLFieldSetElement>(`[data-checkout-step="${checkoutStep}"]`);
    if (!panel) return;
    if (checkoutStep === 1) {
      const pin = panel.querySelector<HTMLInputElement>('input[name="pincode"]');
      const city = panel.querySelector<HTMLInputElement>('input[name="city"]');
      const state = panel.querySelector<HTMLSelectElement>('select[name="stateCode"]');
      if (pin?.checkValidity() && (!city?.value.trim() || !state?.value)) {
        await lookupPostalCode(pin);
      }
    }
    const fields = Array.from(panel.querySelectorAll<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>("input, select, textarea"));
    const invalid = fields.find((field) => !field.checkValidity());
    if (invalid) { invalid.reportValidity(); invalid.focus(); return; }
    setCheckoutStep((current) => Math.min(2, current + 1));
  }

  async function lookupPostalCode(input: HTMLInputElement) {
    const pin = input.value.trim();
    if (!/^[1-9][0-9]{5}$/.test(pin)) { setPostalMessage(""); return false; }
    setPostalMessage("PIN details are being checked…");
    try {
      const response = await fetch("/api/postal-code/" + encodeURIComponent(pin), { cache: "no-store" });
      const body = await response.json() as { city?: string; state?: string; stateCode?: string; error?: string };
      if (!response.ok || !body.city || !body.state || !body.stateCode) throw new Error(body.error || "City and state could not be found.");
      const currentPin = formRef.current?.elements.namedItem("pincode") as HTMLInputElement | null;
      if (currentPin?.value.trim() !== pin) return false;
      const city = formRef.current?.elements.namedItem("city") as HTMLInputElement | null;
      const state = formRef.current?.elements.namedItem("stateCode") as HTMLSelectElement | null;
      if (city) city.value = body.city;
      if (state) state.value = body.stateCode;
      setPostalMessage(body.city + ", " + body.state + " added. Please check the address.");
      return true;
    } catch (cause) {
      setPostalMessage(cause instanceof Error ? cause.message : "Enter city and state manually.");
      return false;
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
          <p className="eyebrow">Almost yours</p><h1>Guest checkout</h1>
          <p>Secure checkout. Final total payment से पहले दिखेगा।</p>
        </div>
        {!isReady ? <p aria-live="polite">Your bag is loading…</p> : null}
        {isReady && rows.length === 0 ? <section className={styles.empty}><h2>Your bag is empty.</h2><p>Add an approved design before starting checkout.</p><Link className="button button-dark" href="/shop">Explore the shop</Link></section> : null}
        {isReady && rows.length > 0 ? (
          <div className={styles.columns}>
            <section className={styles.panel}>
              <h2>Checkout</h2>
              <ol className={styles.stepper} aria-label="Checkout progress">
                {["Contact","Address","Payment"].map((label,index)=><li className={checkoutStep===index?styles.stepActive:checkoutStep>index?styles.stepDone:""} key={label}><span>{index+1}</span><strong>{label}</strong></li>)}
              </ol>
              {error ? <p className={styles.error} role="alert" aria-live="assertive">{error}</p> : null}
              <form ref={formRef} noValidate onSubmit={submitCheckout} onInvalidCapture={markInvalidField} onInput={handleFormInput}>
                <fieldset className={styles.fields} data-checkout-step="0" hidden={checkoutStep!==0} disabled={busy}>
                  <legend className={styles.stepTitle}>Contact details</legend>
                  <label className={styles.field}>Full name<input autoComplete="name" name="name" minLength={2} maxLength={100} required /></label>
                  <label className={styles.field}>Phone number<input autoComplete="tel" name="phone" inputMode="tel" pattern="[6-9][0-9]{9}" minLength={10} maxLength={10} placeholder="10-digit mobile number" aria-describedby="checkout-phone-help" required /><small className={styles.fieldHint} id="checkout-phone-help">Enter your 10-digit Indian mobile number.</small></label>
                  <label className={styles.field + " " + styles.fieldWide}>Email address (optional)<input autoComplete="email" name="email" type="email" maxLength={254} /></label>
                  <label className={styles.consent + " " + styles.fieldWide}><input type="checkbox" name="whatsappConsent" /><span>Send order updates on WhatsApp. No promotional messages.</span></label>
                </fieldset>
                <fieldset className={styles.fields} data-checkout-step="1" hidden={checkoutStep!==1} disabled={busy}>
                  <legend className={styles.stepTitle}>Delivery address</legend>
                  <label className={styles.field}>PIN code<input autoComplete="postal-code" name="pincode" inputMode="numeric" pattern="[1-9][0-9]{5}" minLength={6} maxLength={6} aria-describedby="checkout-pincode-help" onBlur={(event)=>{ void lookupPostalCode(event.currentTarget); }} required /><small className={styles.fieldHint} id="checkout-pincode-help">Enter your six-digit delivery PIN.</small></label>
                  {postalMessage ? <p className={styles.postalMessage} role="status">{postalMessage}</p> : null}
                  <label className={styles.field + " " + styles.fieldWide}>Address line 1<input autoComplete="address-line1" name="addressLine1" minLength={4} maxLength={160} required /></label>
                  <label className={styles.field + " " + styles.fieldWide}>Address line 2 (optional)<input autoComplete="address-line2" name="addressLine2" maxLength={160} /></label>
                  <label className={styles.field}>City<input autoComplete="address-level2" name="city" minLength={2} maxLength={80} required /></label>
                  <label className={styles.field}>State / Union Territory<select name="stateCode" autoComplete="address-level1" defaultValue="" required><option value="" disabled>Select delivery state</option>{INDIAN_STATES.map((item)=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
                  <label className={styles.consent + " " + styles.fieldWide}><input type="checkbox" checked={billingSameAsShipping} onChange={(event)=>setBillingSameAsShipping(event.target.checked)} /><span>Billing address is same as delivery address</span></label>
                  <label className={styles.consent + " " + styles.fieldWide}><input type="checkbox" checked={businessInvoice} onChange={(event)=>setBusinessInvoice(event.target.checked)} /><span>Business invoice चाहिए?</span></label>
                  {businessInvoice ? <label className={styles.field + " " + styles.fieldWide}>GSTIN<input name="buyerGstin" autoCapitalize="characters" maxLength={15} pattern="[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]" placeholder="15-character GSTIN" aria-describedby="checkout-gstin-help" required /><small className={styles.fieldHint} id="checkout-gstin-help">Enter the GSTIN registered to the billing business.</small></label> : null}
                  {!billingSameAsShipping ? <>
                    <h3 className={styles.fieldWide}>Billing address</h3>
                    <label className={styles.field + " " + styles.fieldWide}>Address line 1<input name="billingAddressLine1" minLength={4} maxLength={160} required /></label>
                    <label className={styles.field + " " + styles.fieldWide}>Address line 2 (optional)<input name="billingAddressLine2" maxLength={160} /></label>
                    <label className={styles.field}>City<input name="billingCity" minLength={2} maxLength={80} required /></label>
                    <label className={styles.field}>PIN code<input name="billingPincode" inputMode="numeric" pattern="[1-9][0-9]{5}" minLength={6} maxLength={6} required /></label>
                    <label className={styles.field + " " + styles.fieldWide}>State<select name="billingStateCode" defaultValue="" required><option value="" disabled>Select billing state</option>{INDIAN_STATES.map((item)=><option key={item.code} value={item.code}>{item.name}</option>)}</select></label>
                  </> : null}
                  <label className={styles.field + " " + styles.fieldWide}>Delivery notes (optional)<textarea name="deliveryNotes" maxLength={500} /></label>
                </fieldset>
                <fieldset className={styles.fields} data-checkout-step="2" hidden={checkoutStep!==2} disabled={busy}>
                  <legend className={styles.stepTitle}>Payment</legend>
                  <p className={styles.status}>Your final order total, including delivery and applicable taxes, will be shown before you pay.</p>
                  <p className={styles.summaryNote}>After you continue, your secure order page opens automatically. Complete payment there and use the same page to track your order.</p>
                  <p className={styles.summaryNote}>By continuing, you agree to the <Link href="/terms">Terms of Purchase</Link> and acknowledge the <Link href="/privacy">Privacy Policy</Link>.</p>
                </fieldset>
                <div className={styles.stepActions}>
                  {checkoutStep>0 ? <button className={styles.stepBack} type="button" disabled={busy} onClick={()=>setCheckoutStep((step)=>Math.max(0,step-1))}>Back</button> : <Link className={styles.back} href="/cart">Return to your bag</Link>}
                  {checkoutStep<2 ? <button className={styles.submit} type="button" onClick={advanceCheckoutStep}>Continue to {checkoutStep===0?"address":"payment"}</button> : <button className={styles.submit} type="submit" disabled={busy || !catalogueReady}>{busy?"Creating your secure order…":catalogueReady?"Continue to payment":"Review unavailable items"}</button>}
                </div>
                {!catalogueReady ? <p className={styles.summaryNote}>One or more items need a confirmed price or available stock before checkout can continue.</p> : null}
              </form>
            </section>
            <aside className={styles.panel} aria-label="Checkout order summary">
              <h2>Your order</h2>
              {rows.map(({line,product,variant})=><div className={styles.summaryRow} key={line.productId+":"+line.variantId}><span>{product?.name??"Unavailable product"} · {variant?.label??"Unavailable"} × {line.quantity}</span><strong>{variant?.pricePaise==null?"To confirm":formatPrice(variant.pricePaise*line.quantity)}</strong></div>)}
              <div className={styles.summaryRow}><span>Items subtotal</span><strong>{catalogueReady?formatPrice(subtotalPaise):"To be confirmed"}</strong></div>
              <div className={styles.summaryRow}><span>Delivery</span><strong>Shown after PIN check</strong></div>
              <div className={styles.summaryRow}><span>Taxes</span><strong>Shown before payment, if applicable</strong></div>
              <div className={styles.summaryRow+" "+styles.amountTotal}><span>Final total</span><strong>Shown before payment</strong></div>
              <p className={styles.summaryNote}>Secure checkout. Final total payment से पहले दिखेगा।</p>
            </aside>
          </div>
        ) : null}
      </div>
    </main>
  );
}
