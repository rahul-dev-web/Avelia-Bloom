import "server-only";

import { createHash } from "node:crypto";
import { createServiceClient } from "../supabase/service";

export type CustomerInvoiceStatus = {
  order_number: string;
  order_status: string;
  payment_status: string;
  invoice: null | {
    invoice_number: string;
    document_type: string;
    status: string;
    issued_at: string;
  };
};

type Lookup =
  | { kind: "invalid" }
  | { kind: "not_found" }
  | { kind: "unavailable" }
  | { kind: "found"; invoice: CustomerInvoiceStatus };

export async function getCustomerInvoiceStatus(token: string): Promise<Lookup> {
  if (token.length < 32 || token.length > 128 || !/^[A-Za-z0-9_-]+$/.test(token)) {
    return { kind: "invalid" };
  }
  const supabase = createServiceClient();
  if (!supabase) return { kind: "unavailable" };

  const tokenHash = createHash("sha256").update(token).digest("hex");
  const { data, error } = await supabase.rpc("get_invoice_status_by_tracking_token", {
    p_tracking_token_hash: tokenHash,
  });
  if (error) return { kind: "unavailable" };
  if (!data || typeof data !== "object" || Array.isArray(data)) return { kind: "not_found" };

  const value = data as Record<string, unknown>;
  if (typeof value.order_number !== "string" ||
      typeof value.order_status !== "string" ||
      typeof value.payment_status !== "string") return { kind: "not_found" };

  let invoice: CustomerInvoiceStatus["invoice"] = null;
  if (value.invoice && typeof value.invoice === "object" && !Array.isArray(value.invoice)) {
    const item = value.invoice as Record<string, unknown>;
    if (typeof item.invoice_number === "string" &&
        typeof item.document_type === "string" &&
        typeof item.status === "string" &&
        typeof item.issued_at === "string") {
      invoice = {
        invoice_number: item.invoice_number,
        document_type: item.document_type,
        status: item.status,
        issued_at: item.issued_at,
      };
    }
  }
  return {
    kind: "found",
    invoice: {
      order_number: value.order_number,
      order_status: value.order_status,
      payment_status: value.payment_status,
      invoice,
    },
  };
}
