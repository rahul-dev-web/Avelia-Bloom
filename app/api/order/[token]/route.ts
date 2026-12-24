import { createHash } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "../../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");

export async function GET(_request: NextRequest, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (token.length < 32 || token.length > 128 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    return NextResponse.json({ error: "Order not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const supabase = createServiceClient();
  if (!supabase) return NextResponse.json({ error: "Order status is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });

  const { data, error } = await supabase.rpc("get_order_status_by_token", {
    p_tracking_token_hash: hash(token),
  });
  if (error || !data || (Array.isArray(data) && data.length === 0)) {
    return NextResponse.json({ error: "Order not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  return NextResponse.json(data, { headers: { "Cache-Control": "no-store" } });
}
