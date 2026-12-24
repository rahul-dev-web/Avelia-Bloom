import "server-only";
import { createHash } from "node:crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "../supabase/database.types";
import { extractTrackingEntries, extractWaybill, normalizeShipmentStatus } from "./delhivery";

type Service = SupabaseClient<Database>;
export async function persistDelhiveryPayload(supabase: Service, payload: unknown, awbOverride?: string) {
  const awb = awbOverride ?? extractWaybill(payload);
  if (!awb) return { matched: false, inserted: 0 };
  const { data: shipment, error: shipmentError } = await supabase.from("shipments")
    .select("id,order_id").eq("awb", awb).eq("carrier", "delhivery").maybeSingle();
  if (shipmentError || !shipment) return { matched: false, inserted: 0 };
  const events = extractTrackingEntries(payload);
  let inserted = 0;
  for (const event of events) {
    const key = createHash("sha256").update(event.key).digest("hex");
    const { error } = await supabase.from("shipment_events").insert({
      shipment_id: shipment.id,
      provider_event_key: key,
      provider_event_code: event.code,
      event_status: event.status,
      event_description: event.description,
      event_at: event.at,
      provider_payload: event.raw,
    });
    if (!error) inserted += 1;
    else if (error.code !== "23505") throw new Error("Shipment event could not be saved.");
  }
  const { data: latest } = await supabase.from("shipment_events")
    .select("event_status").eq("shipment_id", shipment.id)
    .order("event_at", { ascending: false }).limit(1).maybeSingle();
  await supabase.from("shipments").update({
    shipment_status: latest?.event_status ?? normalizeShipmentStatus(""),
    creation_status: "created",
    last_synced_at: new Date().toISOString(),
    last_error: null,
    updated_at: new Date().toISOString(),
  }).eq("id", shipment.id);
  return { matched: true, inserted, shipmentId: shipment.id, orderId: shipment.order_id };
}
