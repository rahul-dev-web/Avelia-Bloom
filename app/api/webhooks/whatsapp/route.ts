import { createHmac, createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function equalSecret(actual: string, expected: string) {
  const left = Buffer.from(actual);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}
function verifySignature(raw: string, signature: string | null) {
  const secret = process.env.WHATSAPP_APP_SECRET;
  if (!secret || !signature?.startsWith("sha256=")) return false;
  const expected = "sha256=" + createHmac("sha256", secret).update(raw).digest("hex");
  return equalSecret(signature, expected);
}
function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
function text(value: unknown, max = 500) {
  return typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, max) : "";
}

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams;
  const mode = query.get("hub.mode") ?? "";
  const token = query.get("hub.verify_token") ?? "";
  const challenge = query.get("hub.challenge") ?? "";
  const expected = process.env.WHATSAPP_VERIFY_TOKEN;
  if (!expected) return new NextResponse("Webhook verification is not configured.", { status: 503 });
  if (mode === "subscribe" && challenge && equalSecret(token, expected)) {
    return new NextResponse(challenge, { status: 200, headers: { "Content-Type": "text/plain" } });
  }
  return new NextResponse("Forbidden", { status: 403 });
}

export async function POST(request: NextRequest) {
  const raw = await request.text();
  if (raw.length > 1_000_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  if (!verifySignature(raw, request.headers.get("x-hub-signature-256"))) {
    return NextResponse.json({ error: "Invalid webhook signature" }, { status: 401 });
  }
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const service = createServiceClient();
  if (!service) return NextResponse.json({ error: "Webhook processor is not configured" }, { status: 503 });
  let processed = 0;
  try {
    const root = isRecord(payload) && Array.isArray(payload.entry) ? payload.entry : [];
    for (const entry of root) {
      if (!isRecord(entry) || !Array.isArray(entry.changes)) continue;
      for (const change of entry.changes) {
        if (!isRecord(change) || !isRecord(change.value)) continue;
        const value = change.value;
        if (Array.isArray(value.statuses)) {
          for (const statusValue of value.statuses) {
            if (!isRecord(statusValue)) continue;
            const messageId = text(statusValue.id, 200);
            const status = text(statusValue.status, 20).toLowerCase();
            if (!messageId || !["sent", "delivered", "read", "failed"].includes(status)) continue;
            const timestamp = Number(statusValue.timestamp);
            const eventAt = Number.isFinite(timestamp) && timestamp > 0
              ? new Date(timestamp * 1000).toISOString() : new Date().toISOString();
            const errors = Array.isArray(statusValue.errors) && isRecord(statusValue.errors[0])
              ? statusValue.errors[0] as Record<string, unknown> : {};
            const errorCode = text(errors.code, 60);
            const errorMessage = text(errors.title ?? errors.message ?? errors.error_data, 400);
            const key = createHash("sha256")
              .update([messageId, status, String(timestamp), errorCode, errorMessage].join("|"))
              .digest("hex");
            const { error: insertError } = await service.from("notification_provider_events").insert({
              provider_event_key: key,
              provider_message_id: messageId,
              event_status: status,
              event_at: eventAt,
              error_code: errorCode || null,
              error_message: errorMessage || null,
            });
            if (insertError && insertError.code !== "23505") throw new Error("Provider event insert failed.");
            const update = {
              state: status as "sent" | "delivered" | "read" | "failed",
              updated_at: new Date().toISOString(),
              last_error: status === "failed" ? (errorMessage || "Meta reported message delivery failure.") : null,
            };
            await service.from("notification_outbox").update(update).eq("provider_message_id", messageId);
            processed += 1;
          }
        }
        if (Array.isArray(value.messages)) {
          for (const messageValue of value.messages) {
            if (!isRecord(messageValue)) continue;
            const sender = text(messageValue.from, 20);
            const textNode = isRecord(messageValue.text) ? messageValue.text : {};
            const body = text(textNode.body, 200).trim().toUpperCase();
            const button = isRecord(messageValue.button) ? text(messageValue.button.text, 80).toUpperCase() : "";
            const reply = body || button;
            if (/^(STOP|UNSUBSCRIBE|CANCEL|END|QUIT)$/.test(reply) && /^\+?[1-9][0-9]{7,14}$/.test(sender)) {
              const phone = sender.startsWith("+") ? sender : "+" + sender;
              await service.rpc("revoke_whatsapp_consent", { p_phone_e164: phone });
              processed += 1;
            }
          }
        }
      }
    }
    return NextResponse.json({ received: true, processed });
  } catch {
    return NextResponse.json({ error: "WhatsApp webhook event could not be processed" }, { status: 500 });
  }
}
