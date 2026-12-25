import "server-only";
import { createHash } from "node:crypto";
import { createServiceClient } from "../supabase/service";

export type PublicOrderStatus = {
  order_number: string;
  order_status: string;
  payment_status: string;
  gateway_review_required: boolean;
  razorpay_payment_status: string | null;
  total_paise: number;
  currency: string;
  created_at: string;
  order_timeline: Array<{ type: string; from_status: string | null; to_status: string; description: string; at: string }>;
  shipments: Array<{
    carrier: string;
    shipment_status: string;
    awb: string | null;
    tracking_url: string | null;
    events: Array<{ status: string; description: string; at: string }>;
  }>;
};
export async function getPublicOrderStatus(token: string): Promise<PublicOrderStatus | null> {
  if (token.length < 32 || token.length > 128 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const service = createServiceClient();
  if (!service) return null;
  const hash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await service.rpc("get_order_status_by_token", { p_tracking_token_hash: hash });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const value = data as Record<string, unknown>;
  if (typeof value.order_number !== "string" || typeof value.order_status !== "string" ||
      typeof value.payment_status !== "string" || typeof value.total_paise !== "number" ||
      typeof value.currency !== "string" || typeof value.created_at !== "string") return null;
  const orderTimeline = Array.isArray(value.order_timeline) ? value.order_timeline.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return [];
    const event = entry as Record<string, unknown>;
    if (typeof event.type !== "string" || typeof event.to_status !== "string" ||
        typeof event.description !== "string" || typeof event.at !== "string") return [];
    return [{
      type: event.type,
      from_status: typeof event.from_status === "string" ? event.from_status : null,
      to_status: event.to_status,
      description: event.description,
      at: event.at,
    }];
  }) : [];
  const shipments = Array.isArray(value.shipments) ? value.shipments.flatMap((entry) => {
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return [];
    const shipment = entry as Record<string, unknown>;
    if (typeof shipment.carrier !== "string" || typeof shipment.shipment_status !== "string") return [];
    const events = Array.isArray(shipment.events) ? shipment.events.flatMap((item) => {
      if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
      const event = item as Record<string, unknown>;
      if (typeof event.status !== "string" || typeof event.description !== "string" || typeof event.at !== "string") return [];
      return [{ status: event.status, description: event.description, at: event.at }];
    }) : [];
    return [{
      carrier: shipment.carrier,
      shipment_status: shipment.shipment_status,
      awb: typeof shipment.awb === "string" ? shipment.awb : null,
      tracking_url: typeof shipment.tracking_url === "string" ? shipment.tracking_url : null,
      events,
    }];
  }) : [];
  return {
    order_number: value.order_number,
    order_status: value.order_status,
    payment_status: value.payment_status,
    gateway_review_required: value.gateway_review_required === true,
    razorpay_payment_status: typeof value.razorpay_payment_status === "string" ? value.razorpay_payment_status : null,
    total_paise: value.total_paise,
    currency: value.currency,
    created_at: value.created_at,
    order_timeline: orderTimeline,
    shipments,
  };
}
