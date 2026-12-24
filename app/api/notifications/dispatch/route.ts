import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { dispatchWhatsAppBatch } from "../../../../lib/notifications/whatsapp";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const bearer = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "").trim() ?? "";
  if (!secret || !bearer) return NextResponse.json({ error: "Not configured" }, { status: 503 });
  const expected = Buffer.from(secret);
  const actual = Buffer.from(bearer);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await dispatchWhatsAppBatch(20);
  if (!result.configured) return NextResponse.json(result, { status: 503 });
  return NextResponse.json(result);
}
