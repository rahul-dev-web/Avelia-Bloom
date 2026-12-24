import "server-only";
import { createServiceClient } from "../supabase/service";

type OutboxItem = {
  id: string;
  recipient_e164: string;
  template_id: string | null;
  body_variables: unknown;
};
type GraphError = { message?: string; error_user_msg?: string; code?: number };

function graphVersion() {
  const value = process.env.WHATSAPP_GRAPH_API_VERSION?.trim() || "v27.0";
  return /^v[0-9]+\.[0-9]+$/.test(value) ? value : "v27.0";
}

export function whatsappConfigured() {
  return Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN &&
    process.env.WHATSAPP_PHONE_NUMBER_ID &&
    process.env.WHATSAPP_BUSINESS_ACCOUNT_ID &&
    process.env.WHATSAPP_APP_SECRET &&
    process.env.WHATSAPP_VERIFY_TOKEN
  );
}

export async function dispatchWhatsAppBatch(limit = 10) {
  const service = createServiceClient();
  if (!service) return { configured: false, claimed: 0, sent: 0, failed: 0, error: "Supabase server key is not configured." };
  const token = process.env.WHATSAPP_ACCESS_TOKEN?.trim();
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID?.trim();
  if (!token || !phoneNumberId) {
    return { configured: false, claimed: 0, sent: 0, failed: 0, error: "WhatsApp sender credentials are not configured." };
  }

  const { data: claimed, error } = await service.rpc("claim_notification_outbox", { p_limit: Math.max(1, Math.min(limit, 50)) });
  if (error) return { configured: true, claimed: 0, sent: 0, failed: 0, error: "Notification queue could not be claimed." };
  const batch = (claimed ?? []) as unknown as OutboxItem[];
  let sent = 0;
  let failed = 0;

  for (const item of batch) {
    try {
      if (!item.template_id || !/^\+[1-9][0-9]{7,14}$/.test(item.recipient_e164)) {
        await service.rpc("fail_notification_outbox", {
          p_outbox_id: item.id, p_error: "Template or recipient is not valid.", p_retryable: false,
        });
        failed += 1;
        continue;
      }
      const { data: template, error: templateError } = await service.from("notification_templates")
        .select("template_name,language,category,provider_status,is_enabled")
        .eq("id", item.template_id).maybeSingle();
      if (templateError || !template || template.provider_status !== "APPROVED" ||
          template.category !== "UTILITY" || !template.is_enabled) {
        await service.from("notification_outbox").update({
          state: "blocked", processing_started_at: null,
          last_error: "The mapped template is no longer an enabled, approved UTILITY template.",
          updated_at: new Date().toISOString(),
        }).eq("id", item.id);
        failed += 1;
        continue;
      }
      const variables = Array.isArray(item.body_variables)
        ? item.body_variables.filter((value): value is string => typeof value === "string")
        : [];
      const response = await fetch(
        "https://graph.facebook.com/" + graphVersion() + "/" + phoneNumberId + "/messages",
        {
          method: "POST",
          headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
          body: JSON.stringify({
            messaging_product: "whatsapp",
            recipient_type: "individual",
            to: item.recipient_e164.replace("+", ""),
            type: "template",
            template: {
              name: template.template_name,
              language: { code: template.language },
              components: [{
                type: "body",
                parameters: variables.map((value) => ({ type: "text", text: value })),
              }],
            },
          }),
          cache: "no-store",
          signal: AbortSignal.timeout(20_000),
        }
      );
      const raw = await response.text();
      let body: unknown = {};
      try { body = raw ? JSON.parse(raw) : {}; } catch { body = {}; }
      const message = body && typeof body === "object" && "error" in body
        ? (body as { error?: GraphError }).error : undefined;
      if (!response.ok) {
        const reason = message?.error_user_msg || message?.message || "WhatsApp provider rejected the request.";
        const retryable = response.status === 429;
        await service.rpc("fail_notification_outbox", {
          p_outbox_id: item.id, p_error: reason, p_retryable: retryable,
        });
        failed += 1;
        continue;
      }
      const messages = body && typeof body === "object" && "messages" in body
        ? (body as { messages?: Array<{ id?: string }> }).messages : undefined;
      const messageId = messages?.[0]?.id;
      if (!messageId) {
        await service.rpc("fail_notification_outbox", {
          p_outbox_id: item.id, p_error: "WhatsApp response did not include a message ID; reconcile with Meta before retrying.", p_retryable: false,
        });
        failed += 1;
        continue;
      }
      const completed = await service.rpc("complete_notification_outbox", {
        p_outbox_id: item.id, p_provider_message_id: messageId,
      });
      if (completed.error) {
        await service.from("notification_outbox").update({
          state: "failed", last_error: "Provider accepted the message but queue completion could not be saved.",
          updated_at: new Date().toISOString(),
        }).eq("id", item.id);
        failed += 1;
      } else {
        sent += 1;
      }
    } catch {
      await service.rpc("fail_notification_outbox", {
        p_outbox_id: item.id, p_error: "WhatsApp request outcome is uncertain; reconcile with Meta before retrying.", p_retryable: false,
      });
      failed += 1;
    }
  }
  return { configured: true, claimed: batch.length, sent, failed, error: null };
}
