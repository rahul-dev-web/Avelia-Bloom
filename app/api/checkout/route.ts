import { createHash, randomBytes } from "node:crypto";
import {
  getTrustedCloudflareClientAddress,
  isCheckoutRequestBodyTooLarge,
} from "../../../lib/security/cloudflare-client-ip.mjs";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "../../../lib/supabase/service";
import { getRazorpayConfig } from "../../../lib/payments/razorpay";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CheckoutBody = {
  idempotencyKey?: unknown;
  items?: unknown;
  customer?: unknown;
  shippingAddress?: unknown;
  billingAddress?: unknown;
  customerNote?: unknown;
  whatsappOptIn?: unknown;
  buyerGstin?: unknown;
  placeOfSupplyStateCode?: unknown;
};

type JsonRecord = Record<string, unknown>;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const isRecord = (value: unknown): value is JsonRecord => typeof value === "object" && value !== null && !Array.isArray(value);
const safeText = (value: unknown, max: number) => typeof value === "string" ? value.trim().slice(0, max) : "";

function failure(message: string, status: number, code: string) {
  return NextResponse.json({ error: message, code }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (isCheckoutRequestBodyTooLarge(request.headers)) {
    return failure("Checkout request is too large.", 413, "REQUEST_TOO_LARGE");
  }
  const rawBody = await request.text();
  if (isCheckoutRequestBodyTooLarge(request.headers, rawBody)) {
    return failure("Checkout request is too large.", 413, "REQUEST_TOO_LARGE");
  }

  let body: CheckoutBody;
  try {
    body = JSON.parse(rawBody) as CheckoutBody;
  } catch {
    return failure("Invalid JSON request.", 400, "INVALID_REQUEST");
  }

  if (!isRecord(body)) return failure("Invalid checkout request.", 400, "INVALID_REQUEST");
  const idempotencyKey = safeText(body.idempotencyKey, 64);
  if (!UUID.test(idempotencyKey)) return failure("A valid idempotency key is required.", 400, "INVALID_IDEMPOTENCY_KEY");
  if (!Array.isArray(body.items) || body.items.length < 1 || body.items.length > 20) {
    return failure("Choose between 1 and 20 cart lines.", 400, "INVALID_ITEMS");
  }

  const items = body.items.map((item) => {
    if (!isRecord(item)) return null;
    const productId = safeText(item.productId, 64);
    const variantId = safeText(item.variantId, 64);
    const quantity = item.quantity;
    if (!UUID.test(productId) || !UUID.test(variantId) || !Number.isInteger(quantity) || Number(quantity) < 1 || Number(quantity) > 99) return null;
    return { productId, variantId, quantity: Number(quantity) };
  });
  if (items.some((item) => item === null)) return failure("One or more cart lines are invalid.", 400, "INVALID_ITEMS");
  const normalizedItems = (items as Array<{ productId: string; variantId: string; quantity: number }>).sort((a,b) => a.variantId.localeCompare(b.variantId));
  if (new Set(normalizedItems.map((item) => item.variantId)).size !== normalizedItems.length) {
    return failure("A variant can appear only once in the cart.", 400, "DUPLICATE_VARIANT");
  }

  if (!isRecord(body.customer) || !isRecord(body.shippingAddress)) {
    return failure("Customer and delivery details are required.", 400, "INVALID_DELIVERY_DETAILS");
  }
  const customerName = safeText(body.customer.name, 100);
  const phone = safeText(body.customer.phone, 20).replace(/[\s()+-]/g, "");
  const email = safeText(body.customer.email, 254).toLowerCase();
  const pincode = safeText(body.shippingAddress.pincode, 6);
  const address = {
    line1: safeText(body.shippingAddress.line1, 160),
    line2: safeText(body.shippingAddress.line2, 160),
    city: safeText(body.shippingAddress.city, 80),
    state: safeText(body.shippingAddress.state, 80),
    stateCode: safeText(body.placeOfSupplyStateCode, 2),
    pincode,
  };
  let billingAddress = address;
  if (body.billingAddress !== null && body.billingAddress !== undefined) {
    if (!isRecord(body.billingAddress)) return failure("Billing address is invalid.", 400, "INVALID_BILLING_ADDRESS");
    billingAddress = {
      line1: safeText(body.billingAddress.line1, 160),
      line2: safeText(body.billingAddress.line2, 160),
      city: safeText(body.billingAddress.city, 80),
      state: safeText(body.billingAddress.state, 80),
      stateCode: safeText(body.billingAddress.stateCode, 2),
      pincode: safeText(body.billingAddress.pincode, 6),
    };
  }
  const customerNote = safeText(body.customerNote, 500);
  const whatsappOptIn = body.whatsappOptIn === true;
  const buyerGstin = safeText(body.buyerGstin, 15).toUpperCase();
  const placeOfSupplyStateCode = safeText(body.placeOfSupplyStateCode, 2);

  if (customerName.length < 2 || !/^[6-9][0-9]{9}$/.test(phone) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      !/^[1-9][0-9]{5}$/.test(pincode) || address.line1.length < 4 ||
      address.city.length < 2 || address.state.length < 2 ||
      (billingAddress.line1.length < 4 || billingAddress.city.length < 2 || billingAddress.state.length < 2 ||
        !/^[1-9][0-9]{5}$/.test(billingAddress.pincode) || !/^(0[1-9]|[12][0-9]|3[0-8]|97)$/.test(billingAddress.stateCode)) ||
      (buyerGstin && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(buyerGstin)) ||
      !/^(0[1-9]|[12][0-9]|3[0-8]|97)$/.test(placeOfSupplyStateCode)) {
    return failure("Check the name, Indian mobile number, email, address and six-digit PIN.", 400, "INVALID_DELIVERY_DETAILS");
  }

  // Fail closed before creating an order when Razorpay server credentials are missing.
  if (!getRazorpayConfig()) {
    return failure("Razorpay payment processing is not configured yet. No order was created.", 503, "PAYMENT_SETUP_REQUIRED");
  }
  try {
    const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
    if (!siteUrl) throw new Error("Missing site URL");
    const site = new URL(siteUrl);
    if (process.env.NODE_ENV === "production" && site.protocol !== "https:") {
      throw new Error("HTTPS is required");
    }
  } catch {
    return failure("The secure store URL is not configured correctly. No order was created.", 503, "SITE_URL_SETUP_REQUIRED");
  }

  const supabase = createServiceClient();
  if (!supabase) return failure("Secure checkout is not configured yet.", 503, "CHECKOUT_SETUP_REQUIRED");

  const canonicalPayload = JSON.stringify({
    items: normalizedItems,
    customer: { name: customerName, phone, email },
    shippingAddress: { ...address, pincode },
    billingAddress,
    customerNote,
    whatsappOptIn,
    buyerGstin,
    placeOfSupplyStateCode,
  });
  const requestFingerprint = hash(canonicalPayload);
  const trackingToken = randomBytes(32).toString("base64url");
  const trackingTokenHash = hash(trackingToken);
  const orderSuffix = randomBytes(4).toString("hex").toUpperCase();
  const orderNumber = `AVB-${Date.now().toString(36).toUpperCase()}-${orderSuffix}`;
  const paymentReference = `AVB-${randomBytes(10).toString("hex").toUpperCase()}`;
  // Production ingress is this Cloudflare Worker. Do not trust caller-controlled forwarding headers.
  const sourceAddress = getTrustedCloudflareClientAddress(request.headers);
  const rateKeyHash = hash(sourceAddress);

  const { data, error } = await supabase.rpc("create_checkout_order_gst", {
    p_idempotency_key: idempotencyKey,
    p_request_fingerprint: requestFingerprint,
    p_tracking_token_hash: trackingTokenHash,
    p_order_number: orderNumber,
    p_payment_reference: paymentReference,
    p_rate_key_hash: rateKeyHash,
    p_customer_name: customerName,
    p_customer_phone: phone,
    p_customer_email: email,
    p_shipping_address: address,
    p_billing_address: billingAddress,
    p_shipping_pincode: pincode,
    p_place_of_supply_state_code: placeOfSupplyStateCode,
    p_buyer_gstin: buyerGstin,
    p_customer_note: customerNote,
    p_items: normalizedItems,
    p_whatsapp_opt_in: whatsappOptIn,
  });

  if (error) {
    const code = error.message.includes("PIN_NOT_SERVICEABLE") ? "PIN_NOT_SERVICEABLE"
      : error.message.includes("UPI_PROFILE_NOT_READY") ? "PAYMENT_SETUP_REQUIRED"
      : error.message.includes("GST_PRODUCT_CLASSIFICATION_REQUIRED") ? "GST_PRODUCT_CLASSIFICATION_REQUIRED"
      : error.message.includes("GST_PRODUCT_HSN_REQUIRED") ? "GST_PRODUCT_HSN_REQUIRED"
      : error.message.includes("GST_SHIPPING_TREATMENT_REQUIRED") ? "GST_SHIPPING_TREATMENT_REQUIRED"
      : error.message.includes("GST_SHIPPING_CLASSIFICATION_REQUIRED") ? "GST_SHIPPING_CLASSIFICATION_REQUIRED"
      : error.message.includes("GST_SELLER_OR_PLACE_OF_SUPPLY_INCOMPLETE") ? "GST_SETUP_REQUIRED"
      : error.message.includes("GST_REGULAR_SCHEME_REQUIRED") || error.message.includes("GST_COMPOSITION_SCHEME_REQUIRED") ? "GST_SETUP_REQUIRED"
      : error.message.includes("GST_CHECKOUT_UPGRADE_REQUIRED") || error.message.includes("GST_SETTINGS_INCOMPLETE") ||
        error.message.includes("GST_SELLER_OR_PLACE_OF_SUPPLY_INCOMPLETE") || error.message.includes("GST_REGULAR_SCHEME_REQUIRED") ||
        error.message.includes("GST_COMPOSITION_SCHEME_REQUIRED") || error.message.includes("GST_COMPLIANCE_CONFIRMATION_REQUIRED") ||
        error.message.includes("GST_SETTINGS_CHANGED_RETRY_CHECKOUT") ? "GST_SETUP_REQUIRED"
      : error.message.includes("GST_E_INVOICE_REQUIRED") ? "GST_E_INVOICE_REQUIRED"
      : error.message.includes("GST_REVERSE_CHARGE_UNSUPPORTED") ? "GST_REVERSE_CHARGE_UNSUPPORTED"
      : error.message.includes("GST_COMPLIANCE_CONFIRMATION_REQUIRED") ? "GST_COMPLIANCE_CONFIRMATION_REQUIRED"
      : error.message.includes("INVALID_BUYER_GSTIN") ? "INVALID_BUYER_GSTIN"
      : error.message.includes("GST_SETTINGS_CHANGED_RETRY_CHECKOUT") ? "GST_SETUP_REQUIRED"
      : error.message.includes("INSUFFICIENT_STOCK") ? "OUT_OF_STOCK"
      : error.message.includes("PRODUCT_OR_VARIANT_UNAVAILABLE") ? "ITEM_UNAVAILABLE"
      : error.message.includes("CHECKOUT_RATE_LIMITED") ? "RATE_LIMITED"
      : error.message.includes("IDEMPOTENCY_PAYLOAD_MISMATCH") ? "IDEMPOTENCY_CONFLICT"
      : error.message.includes("INVALID_CHECKOUT") ? "INVALID_CHECKOUT"
      : "CHECKOUT_UNAVAILABLE";
    const status = code === "RATE_LIMITED" ? 429
      : code === "OUT_OF_STOCK" || code === "ITEM_UNAVAILABLE" || code === "IDEMPOTENCY_CONFLICT" ? 409
      : code.startsWith("GST_") || code === "GST_SETUP_REQUIRED" ? 503
      : code === "PIN_NOT_SERVICEABLE" ? 422
      : code === "INVALID_CHECKOUT" ? 400 : 503;
    return failure(
      code === "PIN_NOT_SERVICEABLE" ? "This PIN code is not serviceable yet."
      : code === "PAYMENT_SETUP_REQUIRED" ? "The store payment profile is not verified yet."
      : code === "OUT_OF_STOCK" ? "One or more items no longer have enough stock."
      : code === "ITEM_UNAVAILABLE" ? "One or more items are not available."
      : code === "IDEMPOTENCY_CONFLICT" ? "This checkout key was already used with different details. Start checkout again."
      : code === "RATE_LIMITED" ? "Too many checkout attempts. Try again later."
      : code === "GST_E_INVOICE_REQUIRED" ? "The store requires an IRN / e-invoice integration before accepting GST-invoiced orders."
      : code === "GST_REVERSE_CHARGE_UNSUPPORTED" ? "This order requires a reverse-charge workflow that is not enabled."
      : code === "GST_COMPLIANCE_CONFIRMATION_REQUIRED" ? "The store's GST compliance settings are awaiting CA confirmation."
      : code === "INVALID_BUYER_GSTIN" ? "Check the buyer GSTIN format and billing registration state."
      : "Checkout could not be completed. No order was placed.",
      status, code
    );
  }

  const result = isRecord(data) ? data : {};
  if (whatsappOptIn) {
    try {
      const { dispatchWhatsAppBatch } = await import("../../../lib/notifications/whatsapp");
      await dispatchWhatsAppBatch(1);
    } catch {
      // Order creation is independent of WhatsApp provider availability.
    }
  }

  return NextResponse.json({
    whatsappUpdatesRequested: whatsappOptIn,
    orderNumber: result.order_number,
    orderStatus: "pending_payment",
    paymentStatus: result.payment_status ?? "pending",
    subtotalPaise: result.subtotal_paise,
    shippingPaise: result.shipping_paise,
    shippingTotalPaise: result.shipping_total_paise ?? result.shipping_paise,
    taxableValuePaise: result.taxable_value_paise ?? result.subtotal_paise,
    cgstPaise: result.cgst_paise ?? 0,
    sgstPaise: result.sgst_paise ?? 0,
    igstPaise: result.igst_paise ?? 0,
    cessPaise: result.cess_paise ?? 0,
    taxTotalPaise: result.tax_total_paise ?? 0,
    documentType: result.document_type ?? "payment_receipt",
    totalPaise: result.total_paise,
    currency: "INR",
    trackingToken,
  }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
