import { createHmac, randomUUID } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { createServiceClient } from "../../../lib/supabase/service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JsonRecord = Record<string, unknown>;
const isRecord = (value: unknown): value is JsonRecord =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max: number) =>
  typeof value === "string" ? value.trim().slice(0, max) : "";

function fail(message: string, status: number, code: string) {
  return NextResponse.json({ error: message, code }, { status, headers: { "Cache-Control": "no-store" } });
}

export async function POST(request: NextRequest) {
  if (process.env.CUSTOMISATION_INTAKE_ENABLED !== "true") {
    return fail("Customisation enquiries are temporarily closed.", 503, "INTAKE_CLOSED");
  }
  const origin = request.headers.get("origin");
  if (!origin) return fail("Request origin is required.", 403, "INVALID_ORIGIN");
  try {
    if (new URL(origin).origin !== request.nextUrl.origin) return fail("Invalid request origin.", 403, "INVALID_ORIGIN");
  } catch {
    return fail("Invalid request origin.", 403, "INVALID_ORIGIN");
  }
  const rawBody = await request.text();
  if (rawBody.length > 12_000) return fail("The enquiry is too large.", 413, "REQUEST_TOO_LARGE");
  let body: unknown;
  try { body = JSON.parse(rawBody); } catch { return fail("Invalid enquiry data.", 400, "INVALID_JSON"); }
  if (!isRecord(body) || !isRecord(body.customer)) return fail("Invalid enquiry data.", 400, "INVALID_INPUT");

  const requestType = text(body.requestType, 32);
  const direction = text(body.direction, 24);
  const brief = text(body.brief, 600);
  const name = text(body.customer.name, 100);
  const email = text(body.customer.email, 254).toLowerCase();
  const phone = text(body.customer.phone, 24).replace(/[^0-9+]/g, "");
  const privacyConsent = body.privacyConsent === true;
  if (!["print_artwork", "colour_direction", "personal_message", "other"].includes(requestType) ||
      !["open", "minimal", "bold", "soft", "playful"].includes(direction) ||
      brief.length < 8 || brief.length > 600 || name.length < 2 || name.length > 100 ||
      (!email && !phone) ||
      (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) ||
      (phone && !/^\+?[1-9][0-9]{7,14}$/.test(phone)) || !privacyConsent) {
    return fail("Check the enquiry details and privacy consent, then try again.", 400, "INVALID_INPUT");
  }

  const supabase = createServiceClient();
  const rateLimitSecret = process.env.CUSTOMISATION_RATE_LIMIT_SECRET;
  const privacyVersion = process.env.CUSTOMISATION_PRIVACY_NOTICE_VERSION?.trim();
  if (!supabase || !rateLimitSecret || rateLimitSecret.length < 32 || !privacyVersion) {
    return fail("The enquiry service is not configured yet.", 503, "INTAKE_SETUP_REQUIRED");
  }

  const address = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    ?? request.headers.get("cf-connecting-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim()
    ?? "unknown";
  const sourceIpHash = createHmac("sha256", rateLimitSecret).update(address).digest("hex");
  const date = new Date().toISOString().slice(0, 10).replace(/-/g, "");
  const requestCode = `AVB-CUS-${date}-${randomUUID().replace(/-/g, "").slice(0, 8).toUpperCase()}`;

  const { data, error } = await supabase.rpc("submit_customisation_request", {
    p_request_code: requestCode,
    p_request_type: requestType,
    p_design_direction: direction,
    p_brief: brief,
    p_customer_name: name,
    p_customer_email: email || null,
    p_customer_phone: phone || null,
    p_reference_file_path: null,
    p_privacy_notice_version: privacyVersion,
    p_source_ip_hash: sourceIpHash,
  });
  if (error) {
    if (error.message.includes("CUSTOMISATION_RATE_LIMITED")) return fail("Too many enquiries from this connection. Please try again later.", 429, "RATE_LIMITED");
    if (error.message.includes("INVALID_CUSTOMISATION_INPUT")) return fail("The enquiry details are invalid.", 400, "INVALID_INPUT");
    return fail("The enquiry could not be saved. Please try again later.", 503, "INTAKE_UNAVAILABLE");
  }
  const row = Array.isArray(data) ? data[0] : null;
  if (!row || !isRecord(row) || row.request_code !== requestCode) return fail("The enquiry could not be confirmed. Please contact Avelia.", 503, "INTAKE_UNAVAILABLE");
  return NextResponse.json({ requestCode }, { status: 201, headers: { "Cache-Control": "no-store" } });
}
