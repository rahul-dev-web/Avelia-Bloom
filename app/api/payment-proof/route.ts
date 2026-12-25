import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return NextResponse.json({
    error: "Manual payment-proof uploads have been retired. Cashfree confirms successful payments automatically.",
    code: "MANUAL_PAYMENT_RETIRED",
  }, { status: 410, headers: { "Cache-Control": "no-store" } });
}
