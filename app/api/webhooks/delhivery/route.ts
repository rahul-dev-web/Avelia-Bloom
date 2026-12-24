import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "../../../../lib/supabase/service";
import { persistDelhiveryPayload } from "../../../../lib/shipping/persist";
import { dispatchWhatsAppBatch } from "../../../../lib/notifications/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
function isAuthorised(request: NextRequest) {
  const secret = process.env.DELHIVERY_WEBHOOK_SECRET;
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!secret || !bearer) return false;
  const expected = Buffer.from(secret);
  const actual = Buffer.from(bearer);
  return expected.length === actual.length && timingSafeEqual(expected, actual);
}
export async function POST(request: NextRequest) {
  if (!isAuthorised(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const raw = await request.text();
  if (raw.length > 128_000) return NextResponse.json({ error: "Payload too large" }, { status: 413 });
  let payload: unknown;
  try { payload = JSON.parse(raw); } catch {
    return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
  }
  const service = createServiceClient();
  if (!service) return NextResponse.json({ error: "Webhook processor is not configured" }, { status: 503 });
  try {
    const entries = Array.isArray(payload) ? payload : [payload];
    let matched = 0;
    let inserted = 0;
    for (const entry of entries) {
      const outcome = await persistDelhiveryPayload(service, entry);
      if (outcome.matched) matched += 1;
      inserted += outcome.inserted;
    }
    if (inserted > 0) {
      try { await dispatchWhatsAppBatch(5); } catch { /* Carrier events are already persisted. */ }
    }
    return NextResponse.json({ accepted: true, matched, inserted });
  } catch {
    return NextResponse.json({ error: "Shipment update could not be processed" }, { status: 500 });
  }
}
