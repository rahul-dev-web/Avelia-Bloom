import type { Metadata } from "next";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import { saveShippingRule, saveUpiProfile, uploadUpiQr } from "../actions";

export const metadata: Metadata = { title: "Store settings", robots: { index: false, follow: false } };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ saved?: string; error?: string; qr?: string }> }) {
  const { supabase } = await requireStoreAdmin();
  const params = await searchParams;
  const [{ data: profile }, { data: rules }] = await Promise.all([
    supabase.from("upi_payment_profiles").select("payee_name,upi_id,qr_storage_path,customer_instructions,is_enabled,verified_at").eq("singleton_key", true).maybeSingle(),
    supabase.from("shipping_serviceability_rules").select("pincode,is_serviceable,shipping_fee_paise,free_shipping_min_order_paise,is_active,effective_from,effective_until").order("pincode"),
  ]);
  const qrPath = params.qr ?? profile?.qr_storage_path ?? "";
  const notices: Record<string,string> = { shipping: "Shipping rule saved.", upi: "UPI payment profile saved.", qr: "Private QR image uploaded." };
  return (
    <AdminWorkspaceShell activeSection="settings">
      <main className={styles.content}>
        <section className={styles.intro}><p className="eyebrow">Store configuration</p><h2>Shipping and payment settings</h2><p>No default PIN coverage, delivery charge, UPI payee or QR is assumed. Checkout will fail closed until an active shipping rule and verified payment profile exist.</p></section>
        {params.saved && notices[params.saved] ? <p className={styles.notice} role="status">{notices[params.saved]}</p> : null}
        {params.error ? <p className={styles.alert} role="alert">Settings could not be saved. Check the values and try again.</p> : null}
        <section className={styles.grid}>
          <article className={styles.panel}>
            <h3>Manual UPI profile</h3>
            <p className={styles.muted}>Enable only after verifying the exact payee name, UPI ID and QR with the bank/UPI app. No customer-submitted screenshot or UTR will mark an order paid.</p>
            <form action={uploadUpiQr} className={styles.form} encType="multipart/form-data">
              <label className={styles.field + " " + styles.wide}>UPI QR image (JPEG/PNG/WebP, max 10 MB)<input type="file" name="file" accept="image/jpeg,image/png,image/webp" required /></label>
              <button className={styles.buttonLight} type="submit">Upload private QR</button>
            </form>
            <form action={saveUpiProfile} className={styles.form}>
              <label className={styles.field}>Payee name<input name="payeeName" defaultValue={profile?.payee_name ?? ""} required maxLength={120} /></label>
              <label className={styles.field}>UPI ID<input name="upiId" defaultValue={profile?.upi_id ?? ""} required maxLength={256} /></label>
              <label className={styles.field + " " + styles.wide}>Private QR storage path<input name="qrStoragePath" value={qrPath} readOnly required /></label>
              <label className={styles.field + " " + styles.wide}>Customer instructions<textarea name="customerInstructions" defaultValue={profile?.customer_instructions ?? ""} maxLength={500} /></label>
              <label className={styles.row}><input type="checkbox" name="enableProfile" defaultChecked={profile?.is_enabled ?? false} /> I verified the payee and QR; enable this UPI profile</label>
              <button className={styles.button} type="submit">Save UPI profile</button>
            </form>
            <p className={styles.muted}>{profile?.is_enabled ? "Enabled · verified at " + new Date(profile.verified_at ?? "").toLocaleString("en-IN") : "Disabled · checkout cannot accept payment without a verified profile."}</p>
          </article>
          <article className={styles.panel}>
            <h3>Add or update PIN shipping rule</h3>
            <p className={styles.muted}>Enter only PIN codes and fees verified with your carrier/fulfilment process. All money values are paise.</p>
            <form action={saveShippingRule} className={styles.form}>
              <label className={styles.field}>PIN code<input name="pincode" inputMode="numeric" pattern="[1-9][0-9]{5}" minLength={6} maxLength={6} required /></label>
              <label className={styles.field}>Shipping fee (paise)<input name="shippingFeePaise" type="number" min="0" step="1" required /></label>
              <label className={styles.field}>Free-shipping minimum (paise)<input name="freeShippingThresholdPaise" type="number" min="0" step="1" /></label>
              <label className={styles.row}><input type="checkbox" name="isServiceable" /> Carrier confirms serviceable</label>
              <label className={styles.row}><input type="checkbox" name="isActive" /> Activate rule</label>
              <button className={styles.button} type="submit">Save PIN rule</button>
            </form>
          </article>
        </section>
        <section className={styles.panel}>
          <div className={styles.row}><h3>Current PIN rules</h3><span className={styles.tag}>{rules?.length ?? 0} rules</span></div>
          {!rules?.length ? <p className={styles.empty}>No shipping rules configured. Checkout will reject all PIN codes until an active rule is added.</p> : null}
          <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>PIN</th><th>Serviceable</th><th>Fee</th><th>Free threshold</th><th>Active</th></tr></thead><tbody>
            {(rules ?? []).map((rule) => <tr key={rule.pincode}><td>{rule.pincode}</td><td>{rule.is_serviceable ? "Yes" : "No"}</td><td>₹{(rule.shipping_fee_paise/100).toFixed(2)}</td><td>{rule.free_shipping_min_order_paise === null ? "None" : "₹"+(rule.free_shipping_min_order_paise/100).toFixed(2)}</td><td>{rule.is_active ? "Yes" : "No"}</td></tr>)}
          </tbody></table></div>
        </section>
      </main>
    </AdminWorkspaceShell>
  );
}
