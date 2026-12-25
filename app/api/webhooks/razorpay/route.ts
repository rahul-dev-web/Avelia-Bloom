import { NextResponse, type NextRequest } from "next/server";
import {
  getRazorpayConfig,
  isRecord,
  razorpayApi,
  sha256,
  verifyRazorpayWebhookSignature,
  type RazorpayPayment,
} from "../../../../lib/payments/razorpay";
import { createServiceClient } from "../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type RazorpayWebhook = {
  event?: string;
  payload?: {
    payment?: {
      entity?: RazorpayPayment;
    };
  };
};

const send = (status: number, body: Record<string, unknown>) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  if (rawBody.length > 128_000) return send(413, { error: "Webhook payload is too large." });

  const config = getRazorpayConfig();
  if (!config?.webhookSecret) {
    return send(503, { error: "Razorpay webhook verification is not configured." });
  }
  const signature = request.headers.get("x-razorpay-signature") ?? "";
  if (!verifyRazorpayWebhookSignature(rawBody, signature, config.webhookSecret)) {
    return send(401, { error: "Invalid webhook signature." });
  }

  let event: RazorpayWebhook;
  try { event = JSON.parse(rawBody) as RazorpayWebhook; }
  catch { return send(400, { error: "Invalid webhook payload." }); }

  const eventType = typeof event.event === "string" ? event.event : "";
  if (eventType !== "payment.captured" && eventType !== "payment.failed") {
    return send(200, { received: true, result: "ignored_event" });
  }

  const payloadPayment = event.payload?.payment?.entity;
  if (!isRecord(payloadPayment)) {
    return send(400, { error: "Webhook is missing payment details." });
  }

  const paymentId = typeof payloadPayment.id === "string" ? payloadPayment.id : "";
  const orderId = typeof payloadPayment.order_id === "string" ? payloadPayment.order_id : "";
  const eventStatus = eventType === "payment.captured" ? "captured" : "failed";
  const amount = payloadPayment.amount;
  const currency = payloadPayment.currency;

  if (!/^order_[A-Za-z0-9]+$/.test(orderId) || !/^pay_[A-Za-z0-9]+$/.test(paymentId) ||
      typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < 1 ||
      typeof currency !== "string" || !/^[A-Z]{3}$/.test(currency)) {
    return send(400, { error: "Webhook is missing valid payment details." });
  }

  const supabase = createServiceClient();
  if (!supabase) return send(503, { error: "Payment reconciliation service is unavailable." });

  let providerPayment: RazorpayPayment = payloadPayment as RazorpayPayment;
  if (eventType === "payment.captured") {
    try {
      providerPayment = await razorpayApi<RazorpayPayment>(
        config,
        "/payments/" + encodeURIComponent(paymentId),
      );
    } catch {
      return send(503, { error: "Razorpay could not verify this captured payment yet." });
    }
    if (providerPayment.id !== paymentId || providerPayment.order_id !== orderId ||
        providerPayment.status !== "captured" || providerPayment.amount !== amount ||
        providerPayment.currency !== currency) {
      return send(503, { error: "Razorpay payment details are not yet consistent with the captured event." });
    }
  }

  const providerEventId = request.headers.get("x-razorpay-event-id")?.trim();
  const eventKey = sha256("razorpay:webhook:" + (providerEventId || sha256(rawBody)));
  const { data: result, error } = await supabase.rpc("confirm_razorpay_payment", {
    p_razorpay_order_id: orderId,
    p_razorpay_payment_id: paymentId,
    p_amount_paise: amount,
    p_currency: currency,
    p_gateway_status: eventStatus,
    p_event_key: eventKey,
    p_event_type: eventType,
    p_payload_sha256: sha256(rawBody),
  });

  if (error) return send(503, { error: "Razorpay webhook could not be stored safely." });
  return send(200, {
    received: true,
    result: result && typeof result === "object" && "result" in result ? result.result : "accepted",
  });
}
