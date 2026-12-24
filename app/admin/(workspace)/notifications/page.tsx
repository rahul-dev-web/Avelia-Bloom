import type { Metadata } from "next";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import {
  disableWhatsAppTemplate,
  enableApprovedWhatsAppTemplate,
  processWhatsAppNotificationsNow,
  retryWhatsAppNotification,
  submitWhatsAppUtilityTemplate,
  syncWhatsAppTemplates,
} from "../../../../lib/notifications/actions";

export const metadata: Metadata = { title: "WhatsApp notifications", robots: { index: false, follow: false } };
type Query = {
  error?: string; submitted?: string; synced?: string; mapped?: string;
  disabled?: string; retried?: string; processed?: string; failed?: string;
};
const eventNames: Record<string, string> = {
  order_received: "Order received",
  payment_confirmed: "Payment confirmed",
  shipped: "Shipment dispatched",
};
const errors: Record<string, string> = {
  setup: "Add the Meta WhatsApp Business credentials and Supabase server key first.",
  event: "Choose a valid notification event.",
  "template-submit": "Meta did not accept the template submission. Check the account permissions and Meta error details.",
  "template-sync": "Template status sync failed. Check WhatsApp Business Management permission and Meta connection.",
  mapping: "The selected template could not be mapped.",
  "template-not-approved": "Only a Meta-approved UTILITY template can be enabled.",
  retry: "This failed notification could not be queued for retry.",
  dispatch: "The queue worker could not complete this batch.",
};
export default async function NotificationsPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { supabase } = await requireStoreAdmin();
  const query = await searchParams;
  const [{ data: templates }, { data: outbox }, { count: optedInCount }] = await Promise.all([
    supabase.from("notification_templates").select("*").order("last_synced_at", { ascending: false }).limit(100),
    supabase.from("notification_outbox").select("id,event_type,order_id,recipient_e164,state,attempt_count,last_error,created_at,provider_message_id")
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("whatsapp_contact_preferences").select("phone_e164", { count: "exact", head: true }).eq("opted_in", true),
  ]);
  const orderIds = [...new Set((outbox ?? []).map((row) => row.order_id))];
  const { data: orders } = orderIds.length
    ? await supabase.from("orders").select("id,order_number").in("id", orderIds)
    : { data: [] };
  const orderMap = new Map((orders ?? []).map((order) => [order.id, order.order_number]));
  const configured = Boolean(
    process.env.WHATSAPP_ACCESS_TOKEN &&
    process.env.WHATSAPP_PHONE_NUMBER_ID &&
    process.env.WHATSAPP_BUSINESS_ACCOUNT_ID &&
    process.env.WHATSAPP_APP_SECRET &&
    process.env.WHATSAPP_VERIFY_TOKEN
  );
  const counts = (outbox ?? []).reduce<Record<string, number>>((result, row) => {
    result[row.state] = (result[row.state] ?? 0) + 1;
    return result;
  }, {});
  return (
    <AdminWorkspaceShell activeSection="notifications">
      <main className={styles.content}>
        <section className={styles.intro}>
          <p className="eyebrow">Phase 8 · Transactional messaging</p>
          <h2>WhatsApp notifications</h2>
          <p>Consent-based order and shipping updates. The app syncs approval status from Meta; it never treats a submitted or rejected template as approved.</p>
        </section>
        {query.error ? <p className={styles.alert} role="alert">{errors[query.error] ?? "The WhatsApp action failed."}</p> : null}
        {query.submitted ? <p className={styles.notice} role="status">Submitted template {query.submitted}. Wait for Meta approval, then sync status.</p> : null}
        {query.synced ? <p className={styles.notice} role="status">Synced {query.synced} templates from Meta.</p> : null}
        {query.mapped ? <p className={styles.notice} role="status">Approved template mapped to {eventNames[query.mapped] ?? query.mapped}.</p> : null}
        {query.disabled ? <p className={styles.notice} role="status">Template disabled.</p> : null}
        {query.retried ? <p className={styles.notice} role="status">Failed notification placed back in the retry queue.</p> : null}
        {query.processed !== undefined ? <p className={styles.notice} role="status">Batch result: {query.processed} sent, {query.failed ?? "0"} failed.</p> : null}

        <section className={styles.panel}>
          <div className={styles.row}><h3>Connection and consent</h3><span className={styles.tag}>{configured ? "Credentials present" : "Setup required"}</span></div>
          <p className={styles.muted}>WABA ID: {process.env.WHATSAPP_BUSINESS_ACCOUNT_ID ? "present" : "missing"} · Sender phone ID: {process.env.WHATSAPP_PHONE_NUMBER_ID ? "present" : "missing"} · Access token: {process.env.WHATSAPP_ACCESS_TOKEN ? "present" : "missing"} · App secret: {process.env.WHATSAPP_APP_SECRET ? "present" : "missing"}</p>
          <p className={styles.muted}>Current opted-in contacts: {optedInCount ?? 0}. Consent is recorded per order. An unchecked checkout box means no WhatsApp consent and no notification queue entry.</p>
          <p className={styles.muted}>Webhook URL: /api/webhooks/whatsapp · Delivery worker URL: /api/notifications/dispatch (protect CRON_SECRET if you attach an external scheduler).</p>
        </section>

        <section className={styles.panel}>
          <h3>Prepare utility templates</h3>
          <p className={styles.muted}>These fixed English templates are submitted under the UTILITY category. Meta controls approval. Variables are sent in the exact order shown.</p>
          <div className={styles.list}>
            {(["order_received", "payment_confirmed", "shipped"] as const).map((eventType) => (
              <article className={styles.subcard} key={eventType}>
                <strong>{eventNames[eventType]}</strong>
                <p>{eventType === "shipped" ? "Order number · AWB · tracking URL" : "Order number · order total"}</p>
                <form action={submitWhatsAppUtilityTemplate}>
                  <input type="hidden" name="eventType" value={eventType} />
                  <button className={styles.buttonLight} disabled={!configured}>Submit template to Meta</button>
                </form>
              </article>
            ))}
          </div>
          <form action={syncWhatsAppTemplates} className={styles.form}>
            <button className={styles.button} type="submit" disabled={!configured}>Sync template names and approval status from Meta</button>
          </form>
        </section>

        <section className={styles.panel}>
          <div className={styles.row}><h3>Synced templates</h3><span className={styles.tag}>{templates?.length ?? 0} records</span></div>
          {!templates?.length ? <p className={styles.empty}>No templates synced yet. Submit the utility templates and sync their Meta status.</p> : null}
          <div className={styles.list}>
            {(templates ?? []).map((template) => (
              <article className={styles.subcard} key={template.id}>
                <div className={styles.row}><strong>{template.template_name}</strong><span className={styles.tag}>{template.provider_status}</span></div>
                <p>{template.category} · {template.language} · {template.event_type ? eventNames[template.event_type] ?? template.event_type : "Not mapped"}</p>
                {template.provider_status === "APPROVED" && template.category === "UTILITY" ? (
                  <div className={styles.row}>
                    <form action={enableApprovedWhatsAppTemplate}>
                      <input type="hidden" name="templateId" value={template.id} />
                      <label className={styles.field}>Send for<select name="eventType" defaultValue={template.event_type ?? "order_received"}>
                        <option value="order_received">Order received</option>
                        <option value="payment_confirmed">Payment confirmed</option>
                        <option value="shipped">Shipped</option>
                      </select></label>
                      <button className={styles.buttonLight} type="submit">Enable approved template</button>
                    </form>
                    {template.is_enabled ? <form action={disableWhatsAppTemplate}>
                      <input type="hidden" name="templateId" value={template.id} />
                      <button className={styles.buttonLight} type="submit">Disable</button>
                    </form> : null}
                  </div>
                ) : <p className={styles.muted}>This template cannot send until Meta reports APPROVED and category UTILITY.</p>}
              </article>
            ))}
          </div>
        </section>

        <section className={styles.panel}>
          <div className={styles.row}><h3>Notification queue</h3><span className={styles.tag}>{outbox?.length ?? 0} recent</span></div>
          <p className={styles.muted}>Recent states: pending {counts.pending ?? 0} · blocked {counts.blocked ?? 0} · sent {counts.sent ?? 0} · delivered {counts.delivered ?? 0} · failed {counts.failed ?? 0} · suppressed {counts.suppressed ?? 0}</p>
          <form action={processWhatsAppNotificationsNow}>
            <button className={styles.button} type="submit" disabled={!configured}>Process queue now</button>
          </form>
          {!outbox?.length ? <p className={styles.empty}>No consent-backed notification events have been queued yet.</p> : null}
          <div className={styles.list}>
            {(outbox ?? []).map((item) => (
              <article className={styles.subcard} key={item.id}>
                <div className={styles.row}><strong>{eventNames[item.event_type] ?? item.event_type}</strong><span className={styles.tag}>{item.state}</span></div>
                <p>Order {orderMap.get(item.order_id) ?? item.order_id} · recipient ending {item.recipient_e164.slice(-4)} · attempts {item.attempt_count}</p>
                {item.provider_message_id ? <p className={styles.muted}>Provider message ID: {item.provider_message_id}</p> : null}
                {item.last_error ? <p role="alert">{item.last_error}</p> : null}
                {item.state === "failed" ? <form action={retryWhatsAppNotification}>
                  <input type="hidden" name="outboxId" value={item.id} />
                  <button className={styles.buttonLight} type="submit">Retry failed notification</button>
                </form> : null}
              </article>
            ))}
          </div>
        </section>
        <p className={styles.muted}>Automatic dispatch is attempted from checkout, payment approval and carrier tracking events. A protected queue endpoint is available for an external scheduler; no scheduler has been configured by this change.</p>
      </main>
    </AdminWorkspaceShell>
  );
}
