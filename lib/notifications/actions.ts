"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireStoreAdmin } from "../auth/admin";
import { createServiceClient } from "../supabase/service";
import { dispatchWhatsAppBatch } from "./whatsapp";

type EventType = "order_received" | "payment_confirmed" | "shipped";
const field = (form: FormData, key: string) => {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
};
const allowedEvents: EventType[] = ["order_received", "payment_confirmed", "shipped"];
const apiVersion = () => {
  const value = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || "v27.0";
  return /^v[0-9]+\.[0-9]+$/.test(value) ? value : "v27.0";
};
async function graphRequest(path: string, init: RequestInit = {}) {
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  if (!token) throw new Error("WhatsApp access token is missing.");
  const headers = new Headers(init.headers);
  headers.set("Authorization", "Bearer " + token);
  headers.set("Accept", "application/json");
  if (init.body) headers.set("Content-Type", "application/json");
  const response = await fetch("https://graph.facebook.com/" + apiVersion() + path, {
    ...init,
    headers,
    cache: "no-store",
    signal: AbortSignal.timeout(20_000),
  });
  const raw = await response.text();
  let body: unknown = {};
  try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
  if (!response.ok) {
    const error = body && typeof body === "object" && "error" in body
      ? (body as { error?: { message?: string; error_user_msg?: string } }).error : undefined;
    throw new Error(error?.error_user_msg || error?.message || "Meta Graph API request failed.");
  }
  return body as Record<string, unknown>;
}

export async function submitWhatsAppUtilityTemplate(form: FormData) {
  await requireStoreAdmin();
  const eventType = field(form, "eventType") as EventType;
  if (!allowedEvents.includes(eventType)) redirect("/admin/notifications?error=event");
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const service = createServiceClient();
  if (!wabaId || !service) redirect("/admin/notifications?error=setup");

  const templates: Record<EventType, { name: string; text: string; example: string[] }> = {
    order_received: {
      name: "avelia_order_received_v1",
      text: "We have received your Avelia Bloom order {{1}}. Order total: INR {{2}}. We will share a dispatch update when it ships.",
      example: ["AVB-123456", "899.00"],
    },
    payment_confirmed: {
      name: "avelia_payment_confirmed_v1",
      text: "Payment for your Avelia Bloom order {{1}} is confirmed. Amount received: INR {{2}}.",
      example: ["AVB-123456", "899.00"],
    },
    shipped: {
      name: "avelia_order_shipped_v1",
      text: "Your Avelia Bloom order {{1}} has shipped. AWB: {{2}}. Track your parcel: {{3}}",
      example: ["AVB-123456", "123456789012", "https://www.delhivery.com/track/package/123456789012"],
    },
  };
  const definition = templates[eventType];
  try {
    const response = await graphRequest("/" + wabaId + "/message_templates", {
      method: "POST",
      body: JSON.stringify({
        name: definition.name,
        language: "en_US",
        category: "UTILITY",
        allow_category_change: true,
        components: [{
          type: "BODY",
          text: definition.text,
          example: { body_text: [definition.example] },
        }],
      }),
    });
    const providerId = typeof response.id === "string" ? response.id : "";
    if (!providerId) throw new Error("Meta did not return a template ID.");
    const state = typeof response.status === "string" ? response.status.toUpperCase() : "PENDING";
    const category = typeof response.category === "string" ? response.category.toUpperCase() : "UTILITY";
    const { error } = await service.from("notification_templates").upsert({
      provider_template_id: providerId,
      template_name: definition.name,
      language: "en_US",
      category,
      provider_status: ["APPROVED", "PENDING", "REJECTED", "PAUSED", "DISABLED", "IN_APPEAL"].includes(state) ? state : "UNKNOWN",
      components: [{ type: "BODY", text: definition.text }],
      event_type: eventType,
      is_enabled: false,
      last_synced_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    }, { onConflict: "provider_template_id" });
    if (error) throw new Error("Template was submitted but its metadata could not be saved. Sync templates.");
    revalidatePath("/admin/notifications");
    redirect("/admin/notifications?submitted=" + encodeURIComponent(definition.name));
  } catch (error) {
    if (error instanceof Error && "digest" in error &&
        typeof error.digest === "string" && error.digest.startsWith("NEXT_REDIRECT")) throw error;
    redirect("/admin/notifications?error=template-submit");
  }
}

export async function syncWhatsAppTemplates() {
  await requireStoreAdmin();
  const wabaId = process.env.WHATSAPP_BUSINESS_ACCOUNT_ID?.trim();
  const service = createServiceClient();
  if (!wabaId || !service) redirect("/admin/notifications?error=setup");
  try {
    const response = await graphRequest(
      "/" + wabaId + "/message_templates?fields=id,name,status,language,category,components&limit=100",
    );
    const items = Array.isArray(response.data) ? response.data : [];
    let synced = 0;
    for (const value of items) {
      if (!value || typeof value !== "object") continue;
      const item = value as Record<string, unknown>;
      if (typeof item.id !== "string" || typeof item.name !== "string" ||
          typeof item.language !== "string" || typeof item.status !== "string" ||
          typeof item.category !== "string") continue;
      const { data: existing } = await service.from("notification_templates")
        .select("event_type,is_enabled").eq("provider_template_id", item.id).maybeSingle();
      const status = item.status.toUpperCase();
      const category = item.category.toUpperCase();
      const approvedUtility = status === "APPROVED" && category === "UTILITY";
      const { error } = await service.from("notification_templates").upsert({
        provider_template_id: item.id,
        template_name: item.name,
        language: item.language,
        category,
        provider_status: ["APPROVED", "PENDING", "REJECTED", "PAUSED", "DISABLED", "IN_APPEAL"].includes(status) ? status : "UNKNOWN",
        components: Array.isArray(item.components) ? item.components : [],
        event_type: existing?.event_type ?? null,
        is_enabled: Boolean(existing?.is_enabled && approvedUtility),
        last_synced_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      }, { onConflict: "provider_template_id" });
      if (!error) synced += 1;
    }
    revalidatePath("/admin/notifications");
    redirect("/admin/notifications?synced=" + synced);
  } catch (error) {
    if (error instanceof Error && "digest" in error &&
        typeof error.digest === "string" && error.digest.startsWith("NEXT_REDIRECT")) throw error;
    redirect("/admin/notifications?error=template-sync");
  }
}

export async function enableApprovedWhatsAppTemplate(form: FormData) {
  const { user } = await requireStoreAdmin();
  const templateId = field(form, "templateId");
  const eventType = field(form, "eventType") as EventType;
  if (!/^[0-9a-f-]{36}$/i.test(templateId) || !allowedEvents.includes(eventType)) {
    redirect("/admin/notifications?error=mapping");
  }
  const service = createServiceClient();
  if (!service) redirect("/admin/notifications?error=setup");
  const { data: template } = await service.from("notification_templates")
    .select("id,provider_status,category").eq("id", templateId).maybeSingle();
  if (!template || template.provider_status !== "APPROVED" || template.category !== "UTILITY") {
    redirect("/admin/notifications?error=template-not-approved");
  }
  await service.from("notification_templates").update({ is_enabled: false, updated_at: new Date().toISOString() })
    .eq("event_type", eventType).neq("id", templateId);
  const { error } = await service.from("notification_templates").update({
    event_type: eventType, is_enabled: true, updated_by: user.id, updated_at: new Date().toISOString(),
  }).eq("id", templateId);
  if (error) redirect("/admin/notifications?error=mapping");
  await service.from("notification_outbox").update({
    template_id: templateId, state: "pending", next_attempt_at: new Date().toISOString(),
    last_error: null, updated_at: new Date().toISOString(),
  }).eq("event_type", eventType).eq("state", "blocked");
  revalidatePath("/admin/notifications");
  redirect("/admin/notifications?mapped=" + eventType);
}

export async function disableWhatsAppTemplate(form: FormData) {
  await requireStoreAdmin();
  const id = field(form, "templateId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/notifications?error=mapping");
  const service = createServiceClient();
  if (!service) redirect("/admin/notifications?error=setup");
  const { error } = await service.from("notification_templates").update({
    is_enabled: false, updated_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) redirect("/admin/notifications?error=mapping");
  revalidatePath("/admin/notifications");
  redirect("/admin/notifications?disabled=1");
}

export async function retryWhatsAppNotification(form: FormData) {
  await requireStoreAdmin();
  const id = field(form, "outboxId");
  if (!/^[0-9a-f-]{36}$/i.test(id)) redirect("/admin/notifications?error=retry");
  const service = createServiceClient();
  if (!service) redirect("/admin/notifications?error=setup");
  const { error } = await service.from("notification_outbox").update({
    state: "retrying",
    next_attempt_at: new Date().toISOString(),
    processing_started_at: null,
    last_error: null,
    updated_at: new Date().toISOString(),
  }).eq("id", id).eq("state", "failed");
  if (error) redirect("/admin/notifications?error=retry");
  revalidatePath("/admin/notifications");
  redirect("/admin/notifications?retried=1");
}

export async function processWhatsAppNotificationsNow() {
  await requireStoreAdmin();
  const result = await dispatchWhatsAppBatch(20);
  revalidatePath("/admin/notifications");
  redirect("/admin/notifications?processed=" + result.sent + "&failed=" + result.failed +
    (result.error ? "&error=dispatch" : ""));
}
