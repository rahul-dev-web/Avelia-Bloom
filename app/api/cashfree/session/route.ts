import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { cashfreeApi, getCashfreeConfig, isRecord, type CashfreeOrderResponse } from "../../../../lib/payments/cashfree";
import { createServiceClient } from "../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, code: string, error: string) =>
  NextResponse.json({ error, code }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return fail(400, "INVALID_REQUEST", "Invalid payment request."); }

  const trackingToken = isRecord(body) && typeof body.trackingToken === "string" ? body.trackingToken : "";
  if (trackingToken.length < 32 || trackingToken.length > 128 || !/^[A-Za-z0-9_-]+$/.test(trackingToken)) {
    return fail(404, "ORDER_NOT_FOUND", "The secure order link is invalid or expired.");
  }

  const config = getCashfreeConfig();
  if (!config) return fail(503, "CASHFREE_SETUP_REQUIRED", "Cashfree merchant credentials have not been configured on the server.");

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();
  let site: URL;
  try {
    if (!siteUrl) throw new Error("Missing site URL");
    site = new URL(siteUrl);
    if (process.env.NODE_ENV === "production" && site.protocol !== "https:") throw new Error("HTTPS is required");
  } catch {
    return fail(503, "SITE_URL_SETUP_REQUIRED", "The secure store URL is not configured correctly.");
  }

  const supabase = createServiceClient();
  if (!supabase) return fail(503, "PAYMENT_SETUP_REQUIRED", "Secure payment processing is not configured.");

  const tokenHash = createHash("sha256").update(trackingToken).digest("hex");
  const now = new Date().toISOString();
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id,order_number,customer_name,customer_phone,customer_email,total_paise,currency")
    .eq("public_tracking_token_hash", tokenHash)
    .is("public_tracking_token_revoked_at", null)
    .gt("public_tracking_token_expires_at", now)
    .maybeSingle();

  if (orderError || !order) return fail(404, "ORDER_NOT_FOUND", "The secure order link is invalid or expired.");

  const { data: paymentRows, error: paymentError } = await supabase
    .from("payments")
    .select("id,method,payment_status,amount_paise,cashfree_idempotency_key,cashfree_order_id,cashfree_cf_order_id,cashfree_payment_session_id,cashfree_order_status,cashfree_mode,gateway_review_required")
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(1);
  const payment = paymentRows?.[0];

  if (paymentError || !payment || payment.method !== "payment_gateway") {
    return fail(409, "PAYMENT_NOT_AVAILABLE", "This order is not configured for Cashfree checkout.");
  }
  if (payment.payment_status === "verified") return fail(409, "ALREADY_PAID", "This order is already marked as paid.");
  if (payment.gateway_review_required) {
    return fail(409, "PAYMENT_REVIEW_REQUIRED", "Payment has been received but the order needs store reconciliation. Do not pay again.");
  }
  if (payment.payment_status !== "pending") {
    return fail(409, "PAYMENT_NOT_AVAILABLE", "This payment is not accepting another checkout attempt.");
  }
  if (payment.amount_paise !== order.total_paise || order.currency !== "INR" || payment.amount_paise < 100) {
    return fail(409, "PAYMENT_AMOUNT_INVALID", "The order amount is not eligible for Cashfree checkout.");
  }

  if (payment.cashfree_payment_session_id && payment.cashfree_order_id) {
    if (payment.cashfree_mode !== config.mode) {
      return fail(409, "PAYMENT_ENVIRONMENT_MISMATCH", "This payment session belongs to a different Cashfree environment. Contact the store before retrying.");
    }
    if (payment.cashfree_order_status === "PAID") {
      return fail(409, "PAYMENT_CONFIRMATION_PENDING", "Cashfree reports this order as paid. Refresh the order status; do not pay again.");
    }
    return NextResponse.json({
      paymentSessionId: payment.cashfree_payment_session_id,
      mode: config.mode,
      orderId: payment.cashfree_order_id,
    }, { headers: { "Cache-Control": "no-store" } });
  }

  if (payment.cashfree_mode && payment.cashfree_mode !== config.mode) {
    return fail(409, "PAYMENT_ENVIRONMENT_MISMATCH", "This payment order belongs to a different Cashfree environment.");
  }

  const returnUrl = new URL("/order/" + encodeURIComponent(trackingToken), site);
  returnUrl.searchParams.set("cashfree_return", "1");
  returnUrl.searchParams.set("order_id", order.order_number);
  const notifyUrl = new URL("/api/webhooks/cashfree", site);

  const apiOrder = await cashfreeApi<CashfreeOrderResponse>(config, "/orders", {
    method: "POST",
    idempotencyKey: payment.cashfree_idempotency_key,
    body: {
      order_id: order.order_number,
      order_amount: Number((payment.amount_paise / 100).toFixed(2)),
      order_currency: "INR",
      customer_details: {
        customer_id: order.id,
        customer_name: order.customer_name,
        customer_phone: order.customer_phone,
        ...(order.customer_email ? { customer_email: order.customer_email } : {}),
      },
      order_meta: { return_url: returnUrl.toString(), notify_url: notifyUrl.toString() },
      order_note: "Avelia Bloom order " + order.order_number,
      order_tags: { store: "Avelia Bloom", order_number: order.order_number },
    },
  }).catch(() => null);

  if (!apiOrder || apiOrder.order_id !== order.order_number || !apiOrder.payment_session_id ||
      apiOrder.order_currency !== "INR" || Math.round(Number(apiOrder.order_amount) * 100) !== payment.amount_paise) {
    return fail(502, "CASHFREE_ORDER_FAILED", "Cashfree could not prepare a verified payment session. You can retry from this order page.");
  }

  const savedAt = new Date().toISOString();
  const { data: saved, error: saveError } = await supabase
    .from("payments")
    .update({
      cashfree_order_id: apiOrder.order_id,
      cashfree_cf_order_id: apiOrder.cf_order_id == null ? null : String(apiOrder.cf_order_id),
      cashfree_payment_session_id: apiOrder.payment_session_id,
      cashfree_order_status: apiOrder.order_status,
      cashfree_mode: config.mode,
      cashfree_last_checked_at: savedAt,
      updated_at: savedAt,
    })
    .eq("id", payment.id)
    .eq("payment_status", "pending")
    .select("id")
    .maybeSingle();

  if (saveError || !saved) {
    return fail(503, "CASHFREE_SESSION_SAVE_FAILED", "The payment session was created but could not be safely attached to this order. Retry once from the secure order page.");
  }

  return NextResponse.json({
    paymentSessionId: apiOrder.payment_session_id,
    mode: config.mode,
    orderId: apiOrder.order_id,
  }, { headers: { "Cache-Control": "no-store" } });
}
