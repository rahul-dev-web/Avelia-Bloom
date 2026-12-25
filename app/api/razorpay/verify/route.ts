import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  getRazorpayConfig,
  isRecord,
  razorpayApi,
  sha256,
  verifyRazorpayCheckoutSignature,
  type RazorpayOrder,
  type RazorpayPayment,
  type RazorpayPaymentsCollection,
} from "../../../../lib/payments/razorpay";
import { createServiceClient } from "../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const fail = (status: number, code: string, error: string) =>
  NextResponse.json({ error, code }, { status, headers: { "Cache-Control": "no-store" } });

function validToken(value: unknown): value is string {
  return typeof value === "string" && value.length >= 32 && value.length <= 128 &&
    /^[A-Za-z0-9_-]+$/.test(value);
}

function responseFor(
  paymentStatus: string,
  orderStatus: string,
  gatewayPaymentStatus: string | null,
  reviewRequired: boolean,
  message: string,
) {
  return NextResponse.json({
    paymentStatus,
    orderStatus,
    gatewayPaymentStatus,
    reviewRequired,
    message,
  }, { headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return fail(400, "INVALID_REQUEST", "Invalid payment status request."); }

  const trackingToken = isRecord(body) ? body.trackingToken : null;
  if (!validToken(trackingToken)) return fail(404, "ORDER_NOT_FOUND", "The secure order link is invalid or expired.");

  const config = getRazorpayConfig();
  const supabase = createServiceClient();
  if (!supabase || !config) {
    return fail(503, "PAYMENT_SETUP_REQUIRED", "Razorpay payment status is temporarily unavailable.");
  }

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
    .select("id,method,payment_status,amount_paise,razorpay_order_id,razorpay_mode,razorpay_order_status,razorpay_payment_status,gateway_review_required,gateway_review_reason")
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(1);
  const payment = paymentRows?.[0];
  if (paymentError || !payment || payment.method !== "payment_gateway") {
    return fail(409, "PAYMENT_NOT_AVAILABLE", "This order does not have a Razorpay payment record.");
  }

  if (payment.payment_status === "verified") {
    return responseFor(
      "verified",
      "paid",
      payment.razorpay_payment_status,
      payment.gateway_review_required,
      payment.gateway_review_required
        ? "A successful payment needs store reconciliation. Do not pay again."
        : "Payment verified.",
    );
  }

  if (!payment.razorpay_order_id) {
    return responseFor(
      payment.payment_status,
      "pending_payment",
      payment.razorpay_payment_status,
      payment.gateway_review_required,
      "No Razorpay payment attempt has been started yet.",
    );
  }
  if (payment.razorpay_mode !== config.mode) {
    return fail(409, "PAYMENT_ENVIRONMENT_MISMATCH", "This payment belongs to a different Razorpay environment.");
  }

  const suppliedOrderId = isRecord(body) && typeof body.razorpay_order_id === "string" ? body.razorpay_order_id : "";
  const suppliedPaymentId = isRecord(body) && typeof body.razorpay_payment_id === "string" ? body.razorpay_payment_id : "";
  const suppliedSignature = isRecord(body) && typeof body.razorpay_signature === "string" ? body.razorpay_signature : "";
  const hasCallback = Boolean(suppliedOrderId || suppliedPaymentId || suppliedSignature);

  let providerOrder: RazorpayOrder;
  let providerPayment: RazorpayPayment | undefined;
  try {
    providerOrder = await razorpayApi<RazorpayOrder>(
      config,
      "/orders/" + encodeURIComponent(payment.razorpay_order_id),
    );
    if (hasCallback) {
      if (suppliedOrderId !== payment.razorpay_order_id || !/^pay_[A-Za-z0-9]+$/.test(suppliedPaymentId) ||
          !verifyRazorpayCheckoutSignature(payment.razorpay_order_id, suppliedPaymentId, suppliedSignature, config.keySecret)) {
        return fail(401, "INVALID_PAYMENT_SIGNATURE", "Razorpay payment verification failed. The order has not been marked paid.");
      }
      providerPayment = await razorpayApi<RazorpayPayment>(
        config,
        "/payments/" + encodeURIComponent(suppliedPaymentId),
      );
    } else {
      const collection = await razorpayApi<RazorpayPaymentsCollection>(
        config,
        "/orders/" + encodeURIComponent(payment.razorpay_order_id) + "/payments",
      );
      const items = Array.isArray(collection.items) ? collection.items : [];
      const selected = items.find((item) => item.status === "captured") ??
        [...items].sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))[0];
      if (selected) {
        providerPayment = await razorpayApi<RazorpayPayment>(
          config,
          "/payments/" + encodeURIComponent(selected.id),
        );
      }
    }
  } catch {
    return fail(503, "RAZORPAY_STATUS_UNAVAILABLE", "Razorpay could not confirm the latest payment status. Refresh again shortly.");
  }

  if (providerOrder.id !== payment.razorpay_order_id || providerOrder.amount !== payment.amount_paise ||
      providerOrder.currency !== order.currency || providerOrder.currency !== "INR") {
    return fail(409, "PAYMENT_ORDER_MISMATCH", "Razorpay order details do not match the stored order. Contact Avelia.");
  }

  const checkedAt = new Date().toISOString();
  if (!providerPayment) {
    await supabase.from("payments").update({
      razorpay_order_status: providerOrder.status,
      razorpay_payment_status: null,
      razorpay_last_checked_at: checkedAt,
      updated_at: checkedAt,
    }).eq("id", payment.id);
    return responseFor(
      payment.payment_status,
      "pending_payment",
      null,
      payment.gateway_review_required,
      "Razorpay has no payment attempt recorded for this order yet.",
    );
  }

  if (providerPayment.order_id !== payment.razorpay_order_id || providerPayment.currency !== order.currency) {
    return fail(409, "PAYMENT_PROVIDER_MISMATCH", "The Razorpay payment does not belong to this order.");
  }

  if (providerPayment.status !== "captured") {
    await supabase.from("payments").update({
      razorpay_order_status: providerOrder.status,
      razorpay_payment_id: providerPayment.id,
      razorpay_payment_status: providerPayment.status,
      razorpay_last_checked_at: checkedAt,
      updated_at: checkedAt,
    }).eq("id", payment.id);
    const waitingForCapture = providerPayment.status === "authorized";
    return responseFor(
      payment.payment_status,
      "pending_payment",
      providerPayment.status,
      payment.gateway_review_required,
      waitingForCapture
        ? "Razorpay has authorised the payment and is awaiting capture. Do not make another payment."
        : providerPayment.status === "failed"
          ? "Razorpay reports that the payment attempt failed. You can safely try again."
          : "Razorpay has not confirmed a captured payment yet.",
    );
  }

  const eventKey = sha256("razorpay:payment:" + payment.razorpay_order_id + ":" + providerPayment.id);
  const payloadDigest = sha256(JSON.stringify(providerPayment));
  const { data: confirmation, error: confirmationError } = await supabase.rpc("confirm_razorpay_payment", {
    p_razorpay_order_id: payment.razorpay_order_id,
    p_razorpay_payment_id: providerPayment.id,
    p_amount_paise: providerPayment.amount,
    p_currency: providerPayment.currency,
    p_gateway_status: providerPayment.status,
    p_event_key: eventKey,
    p_event_type: hasCallback ? "CHECKOUT_CALLBACK" : "CUSTOMER_STATUS_CHECK",
    p_payload_sha256: payloadDigest,
  });

  if (confirmationError || !confirmation || typeof confirmation !== "object") {
    return fail(503, "PAYMENT_CONFIRMATION_FAILED", "Razorpay found a captured payment but the store could not safely reconcile it yet. Do not pay again; contact the store.");
  }

  const { data: freshRows } = await supabase
    .from("payments")
    .select("payment_status,razorpay_payment_status,gateway_review_required,gateway_review_reason")
    .eq("id", payment.id)
    .limit(1);
  const fresh = freshRows?.[0];
  const result = isRecord(confirmation) && typeof confirmation.result === "string" ? confirmation.result : "pending";
  const reviewRequired = fresh?.gateway_review_required === true ||
    ["amount_mismatch", "stock_unavailable", "duplicate_success"].includes(result);

  return responseFor(
    fresh?.payment_status ?? "pending",
    fresh?.payment_status === "verified" ? "paid" : "pending_payment",
    fresh?.razorpay_payment_status ?? providerPayment.status,
    reviewRequired,
    reviewRequired
      ? fresh?.gateway_review_reason ?? "Payment was received but needs store reconciliation. Do not pay again."
      : fresh?.payment_status === "verified" ? "Payment verified successfully." : "Payment status is still being reconciled.",
  );
}
