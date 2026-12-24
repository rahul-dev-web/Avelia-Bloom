import { createHash, randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const hash = (value: string) => createHash("sha256").update(value).digest("hex");
const fail = (status: number) => NextResponse.json(
  { error: "Payment proof could not be uploaded.", code: "PAYMENT_PROOF_UNAVAILABLE" },
  { status, headers: { "Cache-Control": "no-store" } },
);

function validSignature(bytes: Uint8Array, mime: string) {
  if (mime === "image/jpeg") return bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
  if (mime === "image/png") return [137,80,78,71,13,10,26,10].every((byte,index)=>bytes[index]===byte);
  if (mime === "image/webp") return String.fromCharCode(...bytes.slice(0,4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8,12)) === "WEBP";
  if (mime === "application/pdf") return String.fromCharCode(...bytes.slice(0,5)) === "%PDF-";
  return false;
}

export async function POST(request: NextRequest) {
  const form = await request.formData();
  const token = typeof form.get("trackingToken") === "string" ? String(form.get("trackingToken")) : "";
  const file = form.get("file");
  if (token.length < 32 || token.length > 128 || !/^[A-Za-z0-9_-]+$/.test(token) ||
      !(file instanceof File) || file.size < 1 || file.size > 5 * 1024 * 1024 ||
      !["image/jpeg","image/png","image/webp","application/pdf"].includes(file.type)) return fail(400);

  const bytes = new Uint8Array(await file.arrayBuffer());
  if (!validSignature(bytes,file.type)) return fail(400);

  const supabase = createServiceClient();
  if (!supabase) return fail(503);
  const tokenHash = hash(token);
  const { data: order, error: orderError } = await supabase
    .from("orders").select("id")
    .eq("public_tracking_token_hash",tokenHash)
    .is("public_tracking_token_revoked_at",null)
    .gt("public_tracking_token_expires_at",new Date().toISOString())
    .maybeSingle();
  if (orderError || !order) return fail(404);

  const { data: payments, error: paymentError } = await supabase
    .from("payments").select("id,proof_storage_path,payment_status")
    .eq("order_id",order.id).order("created_at",{ascending:false}).limit(1);
  const payment = payments?.[0];
  if (paymentError || !payment || payment.payment_status !== "submitted") return fail(409);

  const extension = file.type === "image/jpeg" ? "jpg" : file.type === "application/pdf" ? "pdf" : file.type.split("/")[1];
  const path = order.id + "/" + randomUUID() + "." + extension;
  const upload = await supabase.storage.from("payment-proofs").upload(path,file,{
    contentType:file.type,upsert:false,cacheControl:"3600",
  });
  if (upload.error) return fail(503);

  const update = await supabase.from("payments").update({proof_storage_path:path})
    .eq("id",payment.id).eq("payment_status","submitted").select("id").maybeSingle();
  if (update.error || !update.data) {
    await supabase.storage.from("payment-proofs").remove([path]);
    return fail(409);
  }
  if (payment.proof_storage_path) {
    await supabase.storage.from("payment-proofs").remove([payment.proof_storage_path]);
  }
  return NextResponse.json({accepted:true},{headers:{"Cache-Control":"no-store"}});
}
