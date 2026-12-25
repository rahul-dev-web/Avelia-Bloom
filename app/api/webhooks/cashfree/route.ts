import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import {
  cashfreeApi,
  getCashfreeConfig,
  sha256,
  toCashfreePaise,
  verifyCashfreeWebhookSignature,
  type CashfreeOrderResponse,
  type CashfreePaymentAttempt,
} from "../../../../lib/payments/cashfree";
import { createServiceClient } from "../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type CashfreeWebhook = {
  type?: string;
  data?: {
    order?: { order_id?: string; order_amount?: number; order_currency?: string };
    payment?: {
      cf_payment_id?: string | number;
      payment_status?: string;
      payment_amount?: number;
      payment_currency?: string;
    };
  };
};

const send = (status: number, body: Record<string, unknown>) =>
  NextResponse.json(body, { status, headers: { "Cache-Control": "no-store" } });

export async function POST(request: NextRequest) {
  const rawBody = await request.text();
  if (rawBody.length > 128_000) return send(413, { error: "Webhook payload is too large." });

  const config = getCashfreeConfig();
  const signature = request.headers.get("x-webhook-signature") ?? "";
  const timestamp = request.headers.get("x-webhook-timestamp") ?? "";
  if (!config || !verifyCashfreeWebhookSignature(rawBody, signature, timestamp, config.clientSecret)) {
    return send(401, { error: "Invalid webhook signature." });
  }

  let event: CashfreeWebhook;
  try { event = JSON.parse(rawBody) as CashfreeWebhook; }
  catch { return send(400, { error: "Invalid webhook payload." }); }

  const eventType = typeof event.type === "string" ? event.type : "";
  const orderId = event.data?.order?.order_id ?? "";
  const cfPaymentId = event.data?.payment?.cf_payment_id == null ? "" : String(event.data.payment.cf_payment_id);
  const status = event.data?.payment?.payment_status ?? "";
  const eventAmount = toCashfreePaise(event.data?.payment?.payment_amount) ?? 0;
  const eventCurrency = event.data?.payment?.payment_currency ?? event.data?.order?.order_currency ?? "INR";

  if (!orderId || !cfPaymentId || !/^[A-Za-z0-9_-]{1,100}$/.test(cfPaymentId) ||
      !["SUCCESS", "FAILED", "PENDING", "USER_DROPPED", "CANCELLED"].includes(status) ||
      !/^[A-Z]{3}$/.test(eventCurrency)) {
    return send(400, { error: "Webhook is missing required payment details." });
  }

  const supabase = createServiceClient();
  if (!supabase) return send(503, { error: "Payment reconciliation service is unavailable." });

  let reportedAmount = eventAmount;
  let reportedCurrency = eventCurrency;
  let payloadDigest = sha256(rawBody);

  if (status === "SUCCESS") {
    try {
      const cfOrder = await cashfreeApi<CashfreeOrderResponse>(config, "/orders/" + encodeURIComponent(orderId));
      const attempts = await cashfreeApi<CashfreePaymentAttempt[]>(config, "/orders/" + encodeURIComponent(orderId) + "/payments");
      const matchingSuccess = Array.isArray(attempts)
        ? attempts.find((attempt) => String(attempt.cf_payment_id) === cfPaymentId && attempt.payment_status === "SUCCESS")
        : undefined;
      if (cfOrder.order_status !== "PAID" || !matchingSuccess) {
        return send(503, { error: "Cashfree has not exposed this successful payment for verification yet." });
      }

      const orderAmount = toCashfreePaise(cfOrder.order_amount);
      const paymentAmount = toCashfreePaise(matchingSuccess.payment_amount);
      if (orderAmount === null || paymentAmount === null) {
        return send(503, { error: "Cashfree returned an invalid amount for this payment." });
      }

      const { data: localRows, error: localError } = await supabase
        .from("payments")
        .select("id,amount_paise,cashfree_mode")
        .eq("cashfree_order_id", orderId)
        .eq("method", "payment_gateway")
        .limit(1);
      const local = localRows?.[0];
      if (localError) return send(503, { error: "The local Cashfree payment record could not be read." });
      if (local && local.cashfree_mode !== config.mode) {
        return send(409, { error: "This webhook belongs to a different Cashfree environment." });
      }
      if (!local) {
        reportedAmount = paymentAmount;
      } else if (orderAmount !== local.amount_paise) {
        reportedAmount = orderAmount;
      } else {
        reportedAmount = paymentAmount;
      }

      reportedCurrency = cfOrder.order_currency !== "INR" ? cfOrder.order_currency : matchingSuccess.payment_currency;
      payloadDigest = sha256(JSON.stringify({ cfOrder, matchingSuccess }));
    } catch {
      return send(503, { error: "Cashfree could not verify this webhook yet. The provider may retry it." });
    }
  }

  const eventKey = sha256("cashfree:webhook:" + orderId + ":" + cfPaymentId + ":" + status + ":" + eventType);
  const { data: result, error } = await supabase.rpc("confirm_cashfree_payment", {
    p_cashfree_order_id: orderId,
    p_cf_payment_id: cfPaymentId,
    p_amount_paise: reportedAmount,
    p_currency: reportedCurrency,
    p_gateway_status: status,
    p_event_key: eventKey,
    p_event_type: eventType || "PAYMENT_WEBHOOK",
    p_payload_sha256: payloadDigest,
  });

  if (error) return send(503, { error: "Cashfree webhook could not be stored safely." });
  return send(200, {
    received: true,
    result: result && typeof result === "object" && "result" in result ? result.result : "accepted",
  });
}
