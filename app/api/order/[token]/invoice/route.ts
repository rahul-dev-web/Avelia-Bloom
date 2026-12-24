import { createHash } from "node:crypto";
import { NextResponse } from "next/server";
import { createServiceClient } from "../../../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, { params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (token.length < 32 || token.length > 128 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const supabase = createServiceClient();
  if (!supabase) {
    return NextResponse.json({ error: "Invoice download is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await supabase.rpc("get_invoice_download_by_tracking_token", {
    p_tracking_token_hash: tokenHash,
  });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const invoice = data as Record<string, unknown>;
  if (typeof invoice.invoice_number !== "string" || typeof invoice.pdf_storage_path !== "string" ||
      !invoice.pdf_storage_path.startsWith("invoices/") || !invoice.pdf_storage_path.endsWith(".pdf")) {
    return NextResponse.json({ error: "Invoice not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  }
  const { data: signed, error: signError } = await supabase.storage
    .from("invoice-documents")
    .createSignedUrl(invoice.pdf_storage_path, 120, { download: invoice.invoice_number + ".pdf" });
  if (signError || !signed?.signedUrl) {
    return NextResponse.json({ error: "Invoice download is temporarily unavailable." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
  const response = NextResponse.redirect(signed.signedUrl, 302);
  response.headers.set("Cache-Control", "no-store");
  response.headers.set("Referrer-Policy", "no-referrer");
  return response;
}
