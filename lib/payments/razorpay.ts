import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type RazorpayMode = "test" | "live";
export type RazorpayConfig = {
  keyId: string;
  keySecret: string;
  webhookSecret?: string;
  mode: RazorpayMode;
};

export type RazorpayOrder = {
  id: string;
  amount: number;
  amount_paid?: number;
  amount_due?: number;
  currency: string;
  status: string;
  attempts?: number;
  receipt?: string;
};

export type RazorpayPayment = {
  id: string;
  order_id: string;
  amount: number;
  currency: string;
  status: string;
  captured?: boolean;
  created_at?: number;
};

export type RazorpayPaymentsCollection = {
  count?: number;
  items?: RazorpayPayment[];
};

export function getRazorpayConfig(): RazorpayConfig | null {
  const keyId = process.env.RAZORPAY_KEY_ID?.trim() ?? "";
  const keySecret = process.env.RAZORPAY_KEY_SECRET?.trim() ?? "";
  const webhookSecret = process.env.RAZORPAY_WEBHOOK_SECRET?.trim() || undefined;
  const mode: RazorpayMode | null = keyId.startsWith("rzp_live_")
    ? "live"
    : keyId.startsWith("rzp_test_") ? "test" : null;

  if (!keyId || !keySecret || !mode) return null;
  return { keyId, keySecret, webhookSecret, mode };
}

export async function razorpayApi<T>(
  config: RazorpayConfig,
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: "Basic " + Buffer.from(config.keyId + ":" + config.keySecret, "utf8").toString("base64"),
  };
  const response = await fetch("https://api.razorpay.com/v1" + path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
    signal: AbortSignal.timeout(15_000),
  });
  const raw = await response.text();
  let parsed: unknown = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }
  if (!response.ok || parsed === null) {
    throw new Error("Razorpay API request failed with HTTP " + response.status + ".");
  }
  return parsed as T;
}

function safeHexDigest(value: string): Buffer | null {
  if (!/^[0-9a-f]{64}$/i.test(value)) return null;
  return Buffer.from(value, "hex");
}

export function verifyRazorpayCheckoutSignature(
  orderId: string,
  paymentId: string,
  signature: string,
  keySecret: string,
): boolean {
  if (!orderId.startsWith("order_") || !paymentId.startsWith("pay_")) return false;
  const supplied = safeHexDigest(signature);
  if (!supplied) return false;
  const expected = createHmac("sha256", keySecret).update(orderId + "|" + paymentId, "utf8").digest();
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function verifyRazorpayWebhookSignature(
  rawBody: string,
  signature: string,
  webhookSecret: string,
): boolean {
  if (!rawBody || !webhookSecret) return false;
  const supplied = safeHexDigest(signature);
  if (!supplied) return false;
  const expected = createHmac("sha256", webhookSecret).update(rawBody, "utf8").digest();
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
