import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const failure = (status: number) => NextResponse.json(
  { error: "Payment reference could not be submitted.", code: "PAYMENT_REFERENCE_UNAVAILABLE" },
  { status, headers: { "Cache-Control": "no-store" } },
);

export async function POST(request: NextRequest) {
  let body: unknown;
  try { body = await request.json(); } catch { return failure(400); }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return failure(400);
  const token = "trackingToken" in body && typeof body.trackingToken === "string" ? body.trackingToken : "";
  const utr = "utr" in body && typeof body.utr === "string" ? body.utr.trim().toUpperCase() : "";
  if (token.length < 32 || token.length > 128 || !/^[A-Z0-9-]{6,40}$/.test(utr)) return failure(400);

  const supabase = createServiceClient();
  if (!supabase) return failure(503);
  const { data, error } = await supabase.rpc("submit_payment_reference", {
    p_tracking_token_hash: hash(token), p_customer_utr: utr,
  });
  if (error || !data) return failure(404);
  return NextResponse.json({ accepted: true, paymentStatus: "submitted" }, {
    headers: { "Cache-Control": "no-store" },
  });
}
