import type { Metadata } from "next";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import { updateCustomisationRequest } from "./actions";
import styles from "../../../../components/admin/admin-module-screen.module.css";

export const metadata: Metadata = { title: "Customisation requests", robots: { index: false, follow: false } };

export default async function CustomisationsPage({
  searchParams,
}: { searchParams: Promise<{ saved?: string; error?: string }> }) {
  const { supabase } = await requireStoreAdmin();
  const params = await searchParams;
  const { data, error } = await supabase.from("customisation_requests")
    .select("id,request_code,request_type,design_direction,brief,customer_name,customer_email,customer_phone,status,quoted_price_paise,estimated_lead_days,admin_notes,created_at")
    .order("created_at", { ascending: false }).limit(100);

  return (
    <AdminWorkspaceShell activeSection="customisations">
      <section className={styles.intro}>
        <p className="eyebrow">Vibe It Your Way</p>
        <h2>Customisation requests</h2>
        <p>Review ideas and enter only owner-approved quotes, lead times and status changes.</p>
      </section>
      {params.saved === "updated" ? <p role="status">Request updated and audit entry recorded.</p> : null}
      {params.error ? <p role="alert">The request was not updated. Check the values and admin permission.</p> : null}
      {error ? <section className={styles.empty}><h2>Requests could not be loaded</h2><p>Check the migration and owner/admin role.</p></section> :
        !data?.length ? <section className={styles.empty}><h2>No enquiries yet</h2><p>Enquiries appear here after the owner approves the privacy notice and enables intake.</p></section> :
        <section className={styles.grid} aria-label="Customisation requests">
          {data.map((item) => (
            <article className={styles.card} key={item.id}>
              <span>{item.request_code} · {item.status}</span>
              <h2>{item.customer_name}</h2>
              <p>{item.brief}</p>
              <p>{item.request_type.replaceAll("_", " ")} · {item.design_direction}</p>
              <p>{item.customer_email || "No email"} {item.customer_phone || ""}</p>
              <form action={updateCustomisationRequest}>
                <input type="hidden" name="requestId" value={item.id} />
                <label>Status <select name="status" defaultValue={item.status}>
                  {["new","reviewing","quoted","approved","declined","completed","cancelled"].map((status) => <option key={status} value={status}>{status}</option>)}
                </select></label>
                <label>Quote (INR) <input name="quotedPriceRupees" type="number" min="0" step="0.01" defaultValue={item.quoted_price_paise === null ? "" : (item.quoted_price_paise / 100).toFixed(2)} /></label>
                <label>Lead time (days) <input name="estimatedLeadDays" type="number" min="1" max="180" defaultValue={item.estimated_lead_days ?? ""} /></label>
                <label>Internal notes <textarea name="adminNotes" maxLength={2000} defaultValue={item.admin_notes ?? ""} /></label>
                <button type="submit">Save request</button>
              </form>
            </article>
          ))}
        </section>
      }
    </AdminWorkspaceShell>
  );
}
