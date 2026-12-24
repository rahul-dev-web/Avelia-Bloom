import "server-only";

export type DelhiveryEnvironment = "staging" | "production";
export type DelhiverySettings = {
  environment: string;
  origin_pincode: string;
  origin_city: string;
  origin_state: string;
  pickup_location_name: string;
  seller_name: string;
  seller_address: string;
  seller_phone: string;
  package_weight_grams: number;
  package_length_cm: number;
  package_width_cm: number;
  package_height_cm: number;
  shipping_mode: string;
};
export type TrackingEntry = {
  key: string;
  status: string;
  description: string;
  at: string;
  code: string | null;
  raw: { status: string; code: string | null; location: string };
};
export class DelhiveryError extends Error {
  constructor(message: string, readonly status: number | null = null) {
    super(message);
    this.name = "DelhiveryError";
  }
}
const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);
const text = (value: unknown, max = 500) =>
  typeof value === "string" || typeof value === "number" ? String(value).trim().slice(0, max) : "";

function config(environment: DelhiveryEnvironment) {
  const token = (environment === "production"
    ? process.env.DELHIVERY_PRODUCTION_API_TOKEN
    : process.env.DELHIVERY_STAGING_API_TOKEN)?.trim();
  if (!token) throw new DelhiveryError("The Delhivery " + environment + " API token is not configured.");
  return {
    token,
    base: environment === "production"
      ? "https://track.delhivery.com"
      : "https://staging-express.delhivery.com",
  };
}
async function request(url: string, token: string, init: RequestInit = {}) {
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Token " + token);
  if (!headers.has("Accept")) headers.set("Accept", "application/json");
  if (init.body && !headers.has("Content-Type")) headers.set("Content-Type", "application/json");
  let response: Response;
  try {
    response = await fetch(url, {
      ...init,
      headers,
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
  } catch {
    throw new DelhiveryError("Delhivery timed out or could not be reached.");
  }
  const raw = await response.text();
  let body: unknown = raw;
  try { body = raw ? JSON.parse(raw) : {}; } catch { /* Delhivery can return plain text */ }
  if (!response.ok) {
    const message = isRecord(body) ? text(body.error ?? body.message ?? body.remark, 240) : "";
    throw new DelhiveryError(message || "Delhivery rejected the request.", response.status);
  }
  if (isRecord(body) && (body.success === false || body.status === false)) {
    throw new DelhiveryError(text(body.error ?? body.message ?? body.remark, 240) || "Delhivery rejected the request.");
  }
  return body;
}
export async function checkDelhiveryPincode(pin: string, environment: DelhiveryEnvironment) {
  if (!/^[1-9][0-9]{5}$/.test(pin)) throw new DelhiveryError("Enter a valid six-digit PIN code.");
  const { token, base } = config(environment);
  const url = new URL("/c/api/pin-codes/json/", base);
  url.searchParams.set("filter_codes", pin);
  const body = await request(url.toString(), token);
  const rows = isRecord(body) && Array.isArray(body.delivery_codes) ? body.delivery_codes : [];
  const match = rows.find((row) => isRecord(row) && isRecord(row.postal_code));
  if (!isRecord(match) || !isRecord(match.postal_code)) {
    return { serviceable: false, message: "Delhivery returned no serviceability record for this PIN." };
  }
  const postal = match.postal_code;
  const prepaid = text(postal.pre_paid).toUpperCase() === "Y";
  const remarks = text(postal.remarks, 120);
  return {
    serviceable: prepaid && !remarks,
    message: prepaid && !remarks
      ? "Delhivery lists this PIN as prepaid-serviceable."
      : remarks || "Prepaid delivery is not available for this PIN.",
  };
}
export async function calculateDelhiveryFreight(pin: string, settings: DelhiverySettings) {
  if (!/^[1-9][0-9]{5}$/.test(pin) || !/^[1-9][0-9]{5}$/.test(settings.origin_pincode)) {
    throw new DelhiveryError("Origin or destination PIN is invalid.");
  }
  const environment: DelhiveryEnvironment = settings.environment === "production" ? "production" : "staging";
  const { token, base } = config(environment);
  const url = new URL("/api/kinko/v1/invoice/charges/.json", base);
  url.searchParams.set("md", settings.shipping_mode === "Express" ? "E" : "S");
  url.searchParams.set("ss", "Delivered");
  url.searchParams.set("d_pin", pin);
  url.searchParams.set("o_pin", settings.origin_pincode);
  url.searchParams.set("cgm", String(settings.package_weight_grams));
  url.searchParams.set("pt", "Pre-paid");
  url.searchParams.set("l", String(settings.package_length_cm));
  url.searchParams.set("b", String(settings.package_width_cm));
  url.searchParams.set("h", String(settings.package_height_cm));
  const body = await request(url.toString(), token);
  const first = Array.isArray(body) ? body[0] : body;
  if (!isRecord(first)) throw new DelhiveryError("Delhivery did not return a freight estimate.");
  const amount = Number(first.total_amount ?? first.gross_amount);
  if (!Number.isFinite(amount) || amount < 0) throw new DelhiveryError("Delhivery returned an invalid freight estimate.");
  return Math.round(amount * 100);
}
export async function createDelhiveryManifest(
  environment: DelhiveryEnvironment,
  settings: DelhiverySettings,
  shipment: Record<string, unknown>,
) {
  const { token, base } = config(environment);
  const form = new URLSearchParams();
  form.set("format", "json");
  form.set("data", JSON.stringify({
    pickup_location: { name: settings.pickup_location_name },
    shipments: [shipment],
  }));
  return request(base + "/api/cmu/create.json", token, {
    method: "POST",
    body: form.toString(),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
  });
}
export function extractWaybill(payload: unknown): string | null {
  const visited = new Set<object>();
  const walk = (value: unknown, depth = 0): string | null => {
    if (depth > 8 || !isRecord(value) || visited.has(value)) return null;
    visited.add(value);
    for (const key of ["waybill", "awb", "AWB", "wbns"]) {
      const candidate = text(value[key], 40);
      if (/^[0-9]{8,25}$/.test(candidate)) return candidate;
    }
    for (const child of Object.values(value)) {
      if (Array.isArray(child)) {
        for (const item of child) {
          const found = walk(item, depth + 1);
          if (found) return found;
        }
      } else {
        const found = walk(child, depth + 1);
        if (found) return found;
      }
    }
    return null;
  };
  return walk(payload);
}
export async function trackDelhiveryShipment(environment: DelhiveryEnvironment, awb: string, orderNumber?: string) {
  if (!/^[0-9]{8,25}$/.test(awb)) throw new DelhiveryError("AWB is invalid.");
  const { token, base } = config(environment);
  const url = new URL("/api/v1/packages/json/", base);
  url.searchParams.set("waybill", awb);
  if (orderNumber) url.searchParams.set("ref_ids", orderNumber);
  return request(url.toString(), token);
}
export async function cancelDelhiveryShipment(environment: DelhiveryEnvironment, awb: string) {
  if (!/^[0-9]{8,25}$/.test(awb)) throw new DelhiveryError("AWB is invalid.");
  const { token, base } = config(environment);
  return request(base + "/api/p/edit", token, {
    method: "POST",
    body: JSON.stringify({ waybill: awb, cancellation: "true" }),
  });
}
export async function fetchDelhiveryLabel(environment: DelhiveryEnvironment, awb: string) {
  if (!/^[0-9]{8,25}$/.test(awb)) throw new DelhiveryError("AWB is invalid.");
  const { token, base } = config(environment);
  const url = new URL("/api/p/packing_slip", base);
  url.searchParams.set("wbns", awb);
  url.searchParams.set("pdf", "true");
  url.searchParams.set("pdf_size", "4R");
  const body = await request(url.toString(), token);
  const urls: string[] = [];
  const walk = (value: unknown, depth = 0) => {
    if (depth > 5) return;
    if (typeof value === "string" && /^https:\/\/[a-z0-9.-]+\/.+/i.test(value)) urls.push(value);
    else if (Array.isArray(value)) value.forEach((item) => walk(item, depth + 1));
    else if (isRecord(value)) Object.values(value).forEach((item) => walk(item, depth + 1));
  };
  walk(body);
  const labelUrl = urls.find((candidate) => {
    try {
      const host = new URL(candidate).hostname.toLowerCase();
      return host.endsWith(".amazonaws.com") || host.endsWith(".delhivery.com");
    } catch { return false; }
  });
  if (!labelUrl) throw new DelhiveryError("Delhivery did not return a recognised PDF label URL.");
  const result = await fetch(labelUrl, { cache: "no-store", signal: AbortSignal.timeout(25_000) });
  if (!result.ok) throw new DelhiveryError("Delhivery label download failed.", result.status);
  const bytes = new Uint8Array(await result.arrayBuffer());
  if (bytes.length < 8 || bytes.length > 5 * 1024 * 1024 ||
      new TextDecoder().decode(bytes.slice(0, 5)) !== "%PDF-") {
    throw new DelhiveryError("The returned label is not a valid PDF under 5 MB.");
  }
  return bytes;
}
const statuses: Array<[RegExp, string]> = [
  [/out for delivery|ofd/i, "out_for_delivery"],
  [/delivered|delivery.*done/i, "delivered"],
  [/picked.?up|pickup.*done|dispatched/i, "picked_up"],
  [/in.?transit|reached.*hub|departed|arrived.*hub/i, "in_transit"],
  [/return|rto|dto/i, "returned"],
  [/cancel/i, "cancelled"],
  [/fail|undelivered|exception|not delivered/i, "failed"],
  [/manifest|booked|created/i, "created"],
];
export function normalizeShipmentStatus(value: unknown) {
  const raw = text(value, 120);
  for (const [pattern, status] of statuses) if (pattern.test(raw)) return status;
  return "pending";
}
function collectScanArrays(value: unknown, result: Record<string, unknown>[], depth = 0) {
  if (depth > 7 || !isRecord(value)) return;
  for (const [key, child] of Object.entries(value)) {
    if (/shipment_track_activities|scan_detail|scans|activities/i.test(key) && Array.isArray(child)) {
      for (const row of child) if (isRecord(row)) result.push(row);
    } else if (isRecord(child)) collectScanArrays(child, result, depth + 1);
  }
}
export function extractTrackingEntries(payload: unknown): TrackingEntry[] {
  const rows: Record<string, unknown>[] = [];
  collectScanArrays(payload, rows);
  if (!rows.length && isRecord(payload)) {
    const shipment = isRecord(payload.Shipment) ? payload.Shipment : payload;
    rows.push(isRecord(shipment.Status) ? shipment.Status : shipment);
  }
  const seen = new Set<string>();
  return rows.flatMap((row) => {
    const state = isRecord(row.Status) ? row.Status : row;
    const statusValue = state.Status ?? state.status ?? row.status ?? row.Scan ?? row.ScanType;
    const code = text(row.NSLCode ?? row.status_code ?? row.code ?? state.NSLCode, 80) || null;
    const date = text(state.StatusDateTime ?? state.StatusDate ?? row.date ?? row.scan_datetime ?? row.timestamp, 80);
    const parsed = date ? new Date(date) : new Date(NaN);
    if (Number.isNaN(parsed.getTime())) return [];
    const status = normalizeShipmentStatus(statusValue);
    const description = text(state.Instructions ?? state.StatusLocation ?? row.Instructions ?? row.activity ?? row.scan, 240)
      || text(statusValue, 120) || "Shipment status updated";
    const at = parsed.toISOString();
    const key = [code || "", status, description, at].join("|");
    if (seen.has(key)) return [];
    seen.add(key);
    return [{
      key, status, description, at, code,
      raw: { status: text(statusValue, 120), code, location: text(state.StatusLocation ?? row.location, 120) },
    }];
  });
}
