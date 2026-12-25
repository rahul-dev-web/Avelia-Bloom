"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStoreAdmin } from "../../../../lib/auth/admin";

function field(formData: FormData, key: string) {
  const value = formData.get(key);
  return typeof value === "string" ? value.trim() : "";
}

function parseRupees(value: string): number | null | undefined {
  if (!value) return null;
  if (!/^[0-9]{1,8}(?:\.[0-9]{1,2})?$/.test(value)) return undefined;
  const paise = Math.round(Number(value) * 100);
  return Number.isSafeInteger(paise) && paise >= 0 ? paise : undefined;
}

export async function updateCustomisationRequest(formData: FormData) {
  const { supabase } = await requireStoreAdmin();
  const id = field(formData, "requestId");
  const status = field(formData, "status");
  const priceText = field(formData, "quotedPriceRupees");
  const leadText = field(formData, "estimatedLeadDays");
  const notes = field(formData, "adminNotes");
  const quotedPricePaise = parseRupees(priceText);
  const leadDays = leadText ? Number(leadText) : null;

  if (!/^[0-9a-f-]{36}$/i.test(id) ||
      !["new", "reviewing", "quoted", "approved", "declined", "completed", "cancelled"].includes(status) ||
      quotedPricePaise === undefined ||
      (leadText && (!Number.isSafeInteger(leadDays) || Number(leadDays) < 1 || Number(leadDays) > 180)) ||
      notes.length > 2000 ||
      (status === "quoted" && quotedPricePaise === null)) {
    redirect("/admin/customisations?error=invalid");
  }

  const { error } = await supabase.rpc("admin_update_customisation_request", {
    p_request_id: id,
    p_status: status,
    // SQL deliberately accepts NULL for an absent quote or lead time; Supabase typegen models function args as non-nullable.
    p_quoted_price_paise: quotedPricePaise as unknown as number,
    p_estimated_lead_days: leadDays as unknown as number,
    p_admin_notes: notes,
  });

  if (error) {
    const code = error.message.includes("FORBIDDEN") ? "access"
      : error.message.includes("NOT_FOUND") ? "missing" : "save";
    redirect("/admin/customisations?error=" + code);
  }

  revalidatePath("/admin/customisations");
  redirect("/admin/customisations?saved=updated");
}
