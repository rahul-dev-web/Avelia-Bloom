import { createHash, randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  cashfreeApi,
  getCashfreeConfig,
  isRecord,
  sha256,
  toCashfreePaise,
  type CashfreeOrderResponse,
  type CashfreePaymentAttempt,
} from "../../../../lib/payments/cashfree";
import { createServiceClient } from "../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, code: string, error: string) =>
  NextResponse.json({ error, code }, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return fail(400, "INVALID_REQUEST", "Invalid payment status request."); }
  const trackingToken = isRecord(body) && typeof body.trackingToken === "string" ? body.trackingToken : "";
  if (trackingToken.length < 32 || trackingToken.length > 128 || !/^[A-Za-z0-9_-]+$/.test(trackingToken)) {
    return fail(404, "ORDER_NOT_FOUND", "The secure order link is invalid or expired.");
  }

  const supabase = createServiceClient();
  const config = getCashfreeConfig();
  if (!supabase || !config) return fail(503, "PAYMENT_SETUP_REQUIRED", "Payment status is temporarily unavailable.");

  const tokenHash = createHash("sha256").update(trackingToken).digest("hex");
  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id,order_number,total_paise,currency")
    .eq("public_tracking_token_hash", tokenHash)
    .is("public_tracking_token_revoked_at", null)
    .gt("public_tracking_token_expires_at", new Date().toISOString())
    .maybeSingle();
  if (orderError || !order) return fail(404, "ORDER_NOT_FOUND", "The secure order link is invalid or expired.");

  const { data: paymentRows, error: paymentError } = await supabase
    .from("payments")
    .select("id,method,payment_status,amount_paise,cashfree_order_id,cashfree_mode,cashfree_order_status,gateway_review_required,gateway_review_reason")
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(1);
  const payment = paymentRows?.[0];
  if (paymentError || !payment || payment.method !== "payment_gateway") {
    return fail(409, "PAYMENT_NOT_AVAILABLE", "This order does not have a Cashfree payment record.");
  }

  if (payment.payment_status === "verified") {
    return NextResponse.json({
      paymentStatus: "verified",
      orderStatus: "paid",
      reviewRequired: payment.gateway_review_required,
      message: payment.gateway_review_required ? "A successful payment needs store reconciliation. Do not pay again." : "Payment verified.",
    }, { headers: { "Cache-Control": "no-store" } });
  }

  if (!payment.cashfree_order_id) {
    return NextResponse.json({
      paymentStatus: payment.payment_status,
      orderStatus: "pending_payment",
      reviewRequired: payment.gateway_review_required,
      message: "No Cashfree payment attempt has been started yet.",
    }, { headers: { "Cache-Control": "no-store" } });
  }
  if (payment.cashfree_mode !== config.mode) {
    return fail(409, "PAYMENT_ENVIRONMENT_MISMATCH", "This payment belongs to a different Cashfree environment.");
  }

  let cfOrder: CashfreeOrderResponse;
  let attempts: CashfreePaymentAttempt[];
  try {
    cfOrder = await cashfreeApi<CashfreeOrderResponse>(config, "/orders/" + encodeURIComponent(payment.cashfree_order_id));
    attempts = await cashfreeApi<CashfreePaymentAttempt[]>(config, "/orders/" + encodeURIComponent(payment.cashfree_order_id) + "/payments");
  } catch {
    return fail(503, "CASHFREE_STATUS_UNAVAILABLE", "Cashfree could not confirm the latest payment status. Refresh again shortly.");
  }

  const checkedAt = new Date().toISOString();
  const successfulAttempt = Array.isArray(attempts)
    ? attempts.find((attempt) => String(attempt.cf_payment_id ?? "") && attempt.payment_status === "SUCCESS")
    : undefined;

  if (cfOrder.order_status !== "PAID" || !successfulAttempt) {
    const latestStatus = Array.isArray(attempts) && attempts.length
      ? attempts[attempts.length - 1].payment_status
      : payment.payment_status;
    await supabase.from("payments").update({
      cashfree_order_status: cfOrder.order_status,
      cashfree_payment_status: typeof latestStatus === "string" ? latestStatus : null,
      cashfree_last_checked_at: checkedAt,
      updated_at: checkedAt,
    }).eq("id", payment.id);
    return NextResponse.json({
      paymentStatus: payment.payment_status,
      orderStatus: "pending_payment",
      reviewRequired: payment.gateway_review_required,
      message: "Cashfree has not confirmed a successful payment yet.",
    }, { headers: { "Cache-Control": "no-store" } });
  }

  const paymentAmount = toCashfreePaise(successfulAttempt.payment_amount);
  const providerOrderAmount = toCashfreePaise(cfOrder.order_amount);
  const expectedAmount = payment.amount_paise;
  const reportedAmount = providerOrderAmount !== expectedAmount ? providerOrderAmount : paymentAmount;
  const reportedCurrency = cfOrder.order_currency !== order.currency
    ? cfOrder.order_currency
    : successfulAttempt.payment_currency;

  if (paymentAmount === null || providerOrderAmount === null || reportedAmount === null ||
      typeof reportedCurrency !== "string" || !/^[A-Z]{3}$/.test(reportedCurrency)) {
    return fail(502, "CASHFREE_RESPONSE_INVALID", "Cashfree returned an unreadable payment amount or currency.");
  }

  const paymentId = String(successfulAttempt.cf_payment_id);
  const payloadDigest = sha256(JSON.stringify({ cfOrder, successfulAttempt }));
  const eventKey = sha256("cashfree:status-check:" + payment.cashfree_order_id + ":" + paymentId + ":" + Date.now() + ":" + randomUUID());

  const { data: confirmation, error: confirmationError } = await supabase.rpc("confirm_cashfree_payment", {
    p_cashfree_order_id: payment.cashfree_order_id,
    p_cf_payment_id: paymentId,
    p_amount_paise: reportedAmount,
    p_currency: reportedCurrency,
    p_gateway_status: successfulAttempt.payment_status,
    p_event_key: eventKey,
    p_event_type: "CUSTOMER_STATUS_CHECK",
    p_payload_sha256: payloadDigest,
  });

  if (confirmationError || !confirmation || typeof confirmation !== "object") {
    return fail(503, "PAYMENT_CONFIRMATION_FAILED", "Payment was found at Cashfree but the store could not safely reconcile it yet. Do not pay again; contact the store.");
  }

  const { data: freshRows } = await supabase
    .from("payments")
    .select("payment_status,gateway_review_required,gateway_review_reason")
    .eq("id", payment.id)
    .limit(1);
  const fresh = freshRows?.[0];
  const result = isRecord(confirmation) && typeof confirmation.result === "string" ? confirmation.result : "pending";
  const reviewRequired = fresh?.gateway_review_required === true || ["amount_mismatch", "stock_unavailable", "duplicate_success"].includes(result);

  return NextResponse.json({
    paymentStatus: fresh?.payment_status ?? "pending",
    orderStatus: fresh?.payment_status === "verified" ? "paid" : "pending_payment",
    reviewRequired,
    message: reviewRequired
      ? fresh?.gateway_review_reason ?? "Payment was received but needs store reconciliation. Do not pay again."
      : fresh?.payment_status === "verified" ? "Payment verified successfully." : "Payment status is still being reconciled.",
  }, { headers: { "Cache-Control": "no-store" } });
}
