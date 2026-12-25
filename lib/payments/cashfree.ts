import "server-only";

import { createHash, createHmac, timingSafeEqual } from "node:crypto";

export type CashfreeMode = "sandbox" | "production";
export type CashfreeConfig = {
  mode: CashfreeMode;
  baseUrl: string;
  clientId: string;
  clientSecret: string;
  apiVersion: string;
};
export type CashfreeOrderResponse = {
  cf_order_id?: string | number;
  order_id: string;
  order_amount: number;
  order_currency: string;
  order_status: string;
  payment_session_id?: string;
};
export type CashfreePaymentAttempt = {
  cf_payment_id: string | number;
  payment_status: string;
  payment_amount: number;
  payment_currency: string;
};

export function getCashfreeConfig(): CashfreeConfig | null {
  const clientId = process.env.CASHFREE_CLIENT_ID?.trim();
  const clientSecret = process.env.CASHFREE_CLIENT_SECRET?.trim();
  const mode: CashfreeMode = process.env.CASHFREE_MODE === "production" ? "production" : "sandbox";
  if (!clientId || !clientSecret) return null;
  return {
    mode,
    baseUrl: mode === "production" ? "https://api.cashfree.com/pg" : "https://sandbox.cashfree.com/pg",
    clientId,
    clientSecret,
    apiVersion: process.env.CASHFREE_API_VERSION?.trim() || "2026-01-01",
  };
}

export async function cashfreeApi<T>(
  config: CashfreeConfig,
  path: string,
  options: { method?: "GET" | "POST"; body?: unknown; idempotencyKey?: string } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {
    Accept: "application/json",
    "Content-Type": "application/json",
    "x-api-version": config.apiVersion,
    "x-client-id": config.clientId,
    "x-client-secret": config.clientSecret,
  };
  if (options.idempotencyKey) headers["x-idempotency-key"] = options.idempotencyKey;
  const response = await fetch(config.baseUrl + path, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    cache: "no-store",
  });
  const raw = await response.text();
  let parsed: unknown = null;
  try {
    parsed = raw ? JSON.parse(raw) : null;
  } catch {
    parsed = null;
  }
  if (!response.ok) throw new Error("Cashfree API request failed with HTTP " + response.status + ".");
  return parsed as T;
}

export function verifyCashfreeWebhookSignature(
  rawBody: string,
  signature: string,
  timestamp: string,
  clientSecret: string,
): boolean {
  if (!rawBody || !signature || !/^\d{10,16}$/.test(timestamp)) return false;
  const expected = createHmac("sha256", clientSecret).update(timestamp + rawBody, "utf8").digest();
  let supplied: Buffer;
  try {
    supplied = Buffer.from(signature, "base64");
  } catch {
    return false;
  }
  return supplied.length === expected.length && timingSafeEqual(supplied, expected);
}

export function toCashfreePaise(value: unknown): number | null {
  const amount = typeof value === "number" || typeof value === "string" ? Number(value) : Number.NaN;
  if (!Number.isFinite(amount) || amount < 0) return null;
  const paise = Math.round(amount * 100);
  if (!Number.isSafeInteger(paise) || Math.abs(amount * 100 - paise) > 0.001) return null;
  return paise;
}

export function sha256(value: string): string {
  return createHash("sha256").update(value, "utf8").digest("hex");
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}
