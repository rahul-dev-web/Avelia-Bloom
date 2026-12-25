import { createHash, randomBytes } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  getRazorpayConfig,
  isRecord,
  razorpayApi,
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

function checkoutPayload(
  keyId: string,
  orderId: string,
  amountPaise: number,
  orderNumber: string,
  customer: { name: string; phone: string; email: string | null },
) {
  return {
    keyId,
    orderId,
    amountPaise,
    currency: "INR",
    orderNumber,
    prefill: {
      name: customer.name,
      contact: customer.phone,
      ...(customer.email ? { email: customer.email } : {}),
    },
  };
}

export async function POST(request: NextRequest) {
  let body: unknown;
  try { body = await request.json(); }
  catch { return fail(400, "INVALID_REQUEST", "Invalid payment request."); }

  const trackingToken = isRecord(body) ? body.trackingToken : null;
  if (!validToken(trackingToken)) {
    return fail(404, "ORDER_NOT_FOUND", "The secure order link is invalid or expired.");
  }

  const config = getRazorpayConfig();
  if (!config) {
    return fail(503, "RAZORPAY_SETUP_REQUIRED", "Razorpay server credentials are not configured.");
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
    .select("id,method,payment_status,amount_paise,razorpay_order_id,razorpay_order_status,razorpay_payment_id,razorpay_payment_status,razorpay_mode,gateway_review_required")
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .limit(1);
  const payment = paymentRows?.[0];

  if (paymentError || !payment || payment.method !== "payment_gateway") {
    return fail(409, "PAYMENT_NOT_AVAILABLE", "This order is not configured for Razorpay checkout.");
  }
  if (payment.payment_status === "verified") return fail(409, "ALREADY_PAID", "This order is already marked as paid.");
  if (payment.gateway_review_required) {
    return fail(409, "PAYMENT_REVIEW_REQUIRED", "Payment has been received but the order needs store reconciliation. Do not pay again.");
  }
  if (payment.payment_status !== "pending") {
    return fail(409, "PAYMENT_NOT_AVAILABLE", "This payment is not accepting another checkout attempt.");
  }
  if (payment.amount_paise !== order.total_paise || order.currency !== "INR" || payment.amount_paise < 1) {
    return fail(409, "PAYMENT_AMOUNT_INVALID", "The order amount is not eligible for Razorpay checkout.");
  }
  if (payment.razorpay_mode && payment.razorpay_mode !== config.mode) {
    return fail(409, "PAYMENT_ENVIRONMENT_MISMATCH", "This payment belongs to a different Razorpay environment.");
  }

  let previousOrderId = payment.razorpay_order_id;
  if (previousOrderId) {
    let providerOrder: RazorpayOrder;
    let collection: RazorpayPaymentsCollection;
    try {
      providerOrder = await razorpayApi<RazorpayOrder>(config, "/orders/" + encodeURIComponent(previousOrderId));
      collection = await razorpayApi<RazorpayPaymentsCollection>(
        config,
        "/orders/" + encodeURIComponent(previousOrderId) + "/payments",
      );
    } catch {
      return fail(503, "RAZORPAY_STATUS_UNAVAILABLE", "Razorpay could not confirm the previous payment attempt. Refresh the order before retrying.");
    }

    if (providerOrder.id !== previousOrderId || providerOrder.amount !== payment.amount_paise ||
        providerOrder.currency !== order.currency) {
      return fail(409, "PAYMENT_ORDER_MISMATCH", "The stored Razorpay order does not match this store order. Contact Avelia.");
    }

    const attempts = Array.isArray(collection.items) ? collection.items : [];
    const captured = attempts.find((item) => item.status === "captured");
    if (providerOrder.status === "paid" || captured) {
      return fail(409, "PAYMENT_CONFIRMATION_PENDING", "Razorpay has a captured payment for this order. Refresh payment status; do not pay again.");
    }
    const authorised = attempts.find((item) => item.status === "authorized");
    if (authorised) {
      const checkedAt = new Date().toISOString();
      await supabase.from("payments").update({
        razorpay_order_status: providerOrder.status,
        razorpay_payment_id: authorised.id,
        razorpay_payment_status: "authorized",
        razorpay_last_checked_at: checkedAt,
        updated_at: checkedAt,
      }).eq("id", payment.id);
      return fail(409, "PAYMENT_AUTHORIZATION_PENDING", "Razorpay has authorised the payment and is awaiting capture. Do not make another payment.");
    }

    if (providerOrder.status === "created" && (providerOrder.attempts ?? attempts.length) === 0 && attempts.length === 0) {
      return NextResponse.json(
        checkoutPayload(config.keyId, previousOrderId, payment.amount_paise, order.order_number, {
          name: order.customer_name,
          phone: order.customer_phone,
          email: order.customer_email,
        }),
        { headers: { "Cache-Control": "no-store" } },
      );
    }

    if (!attempts.length || !attempts.every((item) => item.status === "failed")) {
      return fail(409, "PAYMENT_ATTEMPT_REVIEW_REQUIRED", "The previous Razorpay attempt is not in a safely retryable state. Refresh status or contact Avelia.");
    }
  }

  const receipt = order.order_number.slice(0, 24) + "-" + randomBytes(6).toString("hex");
  let created: RazorpayOrder;
  try {
    created = await razorpayApi<RazorpayOrder>(config, "/orders", {
      method: "POST",
      body: {
        amount: payment.amount_paise,
        currency: "INR",
        receipt,
        notes: {
          avelia_order_number: order.order_number,
          avelia_payment_record: payment.id,
        },
      },
    });
  } catch {
    return fail(502, "RAZORPAY_ORDER_FAILED", "Razorpay could not prepare the payment order. You can safely retry.");
  }

  if (!created.id || !/^order_[A-Za-z0-9]+$/.test(created.id) ||
      created.amount !== payment.amount_paise || created.currency !== "INR" || created.status !== "created") {
    return fail(502, "RAZORPAY_ORDER_INVALID", "Razorpay returned an order that could not be reconciled safely.");
  }

  const savedAt = new Date().toISOString();
  const update = {
    razorpay_order_id: created.id,
    razorpay_payment_id: null,
    razorpay_order_status: created.status,
    razorpay_payment_status: null,
    razorpay_mode: config.mode,
    razorpay_last_checked_at: savedAt,
    updated_at: savedAt,
  };
  let saveQuery = supabase.from("payments").update(update).eq("id", payment.id);
  saveQuery = previousOrderId
    ? saveQuery.eq("razorpay_order_id", previousOrderId)
    : saveQuery.is("razorpay_order_id", null);
  const { data: saved, error: saveError } = await saveQuery.select("id").maybeSingle();

  if (saveError || !saved) {
    const { data: currentRows } = await supabase
      .from("payments")
      .select("razorpay_order_id,razorpay_mode")
      .eq("id", payment.id)
      .limit(1);
    const current = currentRows?.[0];
    if (!current?.razorpay_order_id || current.razorpay_mode !== config.mode) {
      return fail(503, "RAZORPAY_ORDER_SAVE_FAILED", "The payment order was created but could not be attached safely. Refresh before retrying.");
    }
    return NextResponse.json(
      checkoutPayload(config.keyId, current.razorpay_order_id, payment.amount_paise, order.order_number, {
        name: order.customer_name,
        phone: order.customer_phone,
        email: order.customer_email,
      }),
      { headers: { "Cache-Control": "no-store" } },
    );
  }

  return NextResponse.json(
    checkoutPayload(config.keyId, created.id, payment.amount_paise, order.order_number, {
      name: order.customer_name,
      phone: order.customer_phone,
      email: order.customer_email,
    }),
    { headers: { "Cache-Control": "no-store" } },
  );
}
