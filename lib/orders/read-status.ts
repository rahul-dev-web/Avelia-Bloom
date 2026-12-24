import "server-only";
import { createHash } from "node:crypto";
import { createServiceClient } from "../supabase/service";

export type PublicOrderStatus = {
  order_number: string;
  order_status: string;
  payment_status: string;
  created_at: string;
  shipments: Array<{
    carrier: string;
    shipment_status: string;
    events: Array<{ status: string; description: string; at: string }>;
  }>;
};

export async function getPublicOrderStatus(token: string): Promise<PublicOrderStatus | null> {
  if (token.length < 32 || token.length > 128 || !/^[A-Za-z0-9_-]+$/.test(token)) return null;
  const supabase = createServiceClient();
  if (!supabase) return null;
  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await supabase.rpc("get_order_status_by_token", { p_tracking_token_hash: tokenHash });
  if (error || !data || typeof data !== "object" || Array.isArray(data)) return null;
  const value = data as Record<string, unknown>;
  if (typeof value.order_number !== "string" || typeof value.order_status !== "string" ||
      typeof value.payment_status !== "string" || typeof value.created_at !== "string") return null;
  const shipments = Array.isArray(value.shipments) ? value.shipments.flatMap((shipment) => {
    if (typeof shipment !== "object" || shipment === null || Array.isArray(shipment)) return [];
    const item = shipment as Record<string, unknown>;
    if (typeof item.carrier !== "string" || typeof item.shipment_status !== "string") return [];
    const events = Array.isArray(item.events) ? item.events.flatMap((entry) => {
      if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return [];
      const event = entry as Record<string, unknown>;
      if (typeof event.status !== "string" || typeof event.description !== "string" || typeof event.at !== "string") return [];
      return [{ status: event.status, description: event.description, at: event.at }];
    }) : [];
    return [{ carrier: item.carrier, shipment_status: item.shipment_status, events }];
  }) : [];
  return {
    order_number: value.order_number,
    order_status: value.order_status,
    payment_status: value.payment_status,
    created_at: value.created_at,
    shipments,
  };
}
