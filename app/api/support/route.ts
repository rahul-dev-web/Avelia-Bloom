import { createHmac } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function fail(error: string, status: number) {
  return NextResponse.json({ error }, { status, headers: { "Cache-Control": "no-store" } });
}
const hasContactOrPaymentData = (s: string) =>
  /\b[^\s@]+@[^\s@]+\.[^\s@]+\b/i.test(s) ||
  /(?:\+?91[\s-]?)?[6-9][0-9\s-]{8,12}[0-9]/.test(s) ||
  /\b(?:\d[ -]*?){13,19}\b/.test(s);

export async function POST(request: NextRequest) {
  if (process.env.SUPPORT_AI_ENABLED !== "true") return fail("The support assistant is not available yet.", 503);
  const origin = request.headers.get("origin");
  if (origin) {
    try { if (new URL(origin).origin !== request.nextUrl.origin) return fail("Invalid request origin.", 403); }
    catch { return fail("Invalid request origin.", 403); }
  }
  const raw = await request.text();
  if (raw.length > 4_000) return fail("The message is too long.", 413);
  let body: unknown;
  try { body = JSON.parse(raw); } catch { return fail("Invalid message.", 400); }
  if (typeof body !== "object" || body === null || Array.isArray(body)) return fail("Invalid message.", 400);
  const message = (body as { message?: unknown }).message;
  if (typeof message !== "string" || message.trim().length < 2 || message.trim().length > 600) return fail("Write a message between 2 and 600 characters.", 400);
  if (hasContactOrPaymentData(message)) return fail("Do not share contact or payment details in this chat. Use the official contact channel.", 400);

  const url = process.env.CLOUDFLARE_SUPPORT_AI_URL;
  const secret = process.env.CLOUDFLARE_SUPPORT_AI_SECRET;
  if (!url || !secret || secret.length < 32) return fail("The assistant is not configured yet.", 503);
  let endpoint: URL;
  try {
    endpoint = new URL(url);
    if (endpoint.protocol !== "https:" || !endpoint.hostname.endsWith(".workers.dev") || endpoint.hostname.split(".")[0] !== "avelia-support-ai") return fail("Invalid support service configuration.", 503);
  } catch { return fail("Invalid support service configuration.", 503); }

  const address = request.headers.get("x-vercel-forwarded-for")?.split(",")[0]?.trim()
    ?? request.headers.get("cf-connecting-ip")
    ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
  const clientKey = createHmac("sha256", secret).update(address).digest("hex");
  try {
    const upstream = await fetch(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${secret}`, "x-client-key": clientKey },
      body: JSON.stringify({ message: message.trim() }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
    const result = await upstream.json() as { reply?: unknown };
    if (!upstream.ok || typeof result.reply !== "string" || result.reply.length > 2_000) return fail("The assistant could not reply just now. Please use the official contact details.", upstream.status === 429 ? 429 : 503);
    return NextResponse.json({ reply: result.reply }, { headers: { "Cache-Control": "no-store" } });
  } catch { return fail("The assistant could not connect. Please use the official contact details.", 503); }
}
