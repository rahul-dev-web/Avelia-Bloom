import type { Metadata } from "next";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import {
  cancelDelhiveryShipmentAction,
  createDelhiveryShipment,
  downloadDelhiveryLabel,
  refreshDelhiveryShipment,
  saveDelhiverySettings,
  testDelhiveryPincode,
} from "../../../../lib/shipping/actions";

export const metadata: Metadata = { title: "Shipping · Delhivery", robots: { index: false, follow: false } };
type Query = { saved?: string; error?: string; pin?: string; serviceable?: string; message?: string; freight?: string };
const errors: Record<string, string> = {
  settings: "Check pickup location, origin PIN, seller address, mobile and package dimensions.",
  "settings-save": "Shipping configuration could not be saved.",
  "server-secret": "Server-side Supabase configuration is missing.",
  "settings-missing": "Save pickup and package configuration first.",
  "order-id": "The selected order is invalid.",
  "order-not-paid": "Only fully paid and payment-verified orders can be manifested.",
  "provider-setup": "The matching Delhivery token and enabled pickup configuration are required.",
  "pin-not-serviceable": "Delhivery does not list this destination as prepaid-serviceable.",
  "order-items": "The order has no item snapshot.",
  "address-incomplete": "The delivery address is missing city, state or street details.",
  "shipment-exists": "An outbound shipment already exists. Reconcile its state instead of duplicating it.",
  "shipment-claim": "The order could not be reserved for shipment creation.",
  "manifest-unknown": "Provider outcome is ambiguous. Reconcile with Delhivery using the order reference before retrying.",
  "manifest-record": "AWB may have been generated but local save failed. Reconcile before retrying.",
  "manifest-rejected": "Delhivery rejected the shipment request.",
  "shipment-id": "Shipment reference is invalid.",
  "awb-missing": "AWB or carrier configuration is missing.",
  tracking: "Tracking refresh failed.",
  "cancel-after-dispatch": "Cancellation is allowed only before dispatch.",
  cancel: "Delhivery did not confirm cancellation.",
  label: "The private PDF label could not be generated or stored.",
};
const notices: Record<string, string> = {
  settings: "Delhivery settings saved.",
  shipment: "Shipment manifested and AWB stored.",
  tracking: "Tracking timeline refreshed.",
  cancelled: "Delhivery confirmed cancellation.",
};

export default async function ShippingPage({ searchParams }: { searchParams: Promise<Query> }) {
  const { supabase } = await requireStoreAdmin();
  const query = await searchParams;
  const [{ data: settings }, { data: orders }, { data: shipments }] = await Promise.all([
    supabase.from("shipping_settings").select("*").eq("singleton_key", true).maybeSingle(),
    supabase.from("orders").select("id,order_number,customer_name,shipping_pincode,total_paise")
      .eq("order_status", "paid").eq("payment_status", "verified")
      .order("created_at", { ascending: false }).limit(50),
    supabase.from("shipments").select("id,order_id,awb,shipment_status,creation_status,last_error,last_synced_at,label_storage_path")
      .eq("shipment_type", "outbound").order("created_at", { ascending: false }).limit(100),
  ]);
  const shippedOrders = new Set((shipments ?? []).map((shipment) => shipment.order_id));
  const eligible = (orders ?? []).filter((order) => !shippedOrders.has(order.id));
  const tokenPresent = settings?.environment === "production"
    ? Boolean(process.env.DELHIVERY_PRODUCTION_API_TOKEN)
    : Boolean(process.env.DELHIVERY_STAGING_API_TOKEN);
  const webhookPresent = Boolean(process.env.DELHIVERY_WEBHOOK_SECRET);
  const enabled = Boolean(settings?.enabled && tokenPresent);
  const orderIds = (shipments ?? []).map((shipment) => shipment.order_id);
  const { data: linkedOrders } = orderIds.length
    ? await supabase.from("orders").select("id,order_number,customer_name,shipping_pincode").in("id", orderIds)
    : { data: [] };
  const orderMap = new Map((linkedOrders ?? []).map((order) => [order.id, order]));

  return (
    <AdminWorkspaceShell activeSection="shipping">
      <main className={styles.content}>
        <section className={styles.intro}>
          <p className="eyebrow">Phase 7 · Carrier integration</p>
          <h2>Delhivery fulfilment</h2>
          <p>Shipment creation is an explicit admin action. Only paid, payment-verified orders are eligible. Carrier credentials stay on the server.</p>
        </section>
        {query.saved && notices[query.saved] ? <p className={styles.notice} role="status">{notices[query.saved]}</p> : null}
        {query.error ? <p className={styles.alert} role="alert">{errors[query.error] ?? "Carrier action could not be completed."}</p> : null}
        {query.pin && query.message ? (
          <p className={query.serviceable === "true" ? styles.notice : styles.alert} role="status">
            PIN {query.pin}: {query.message}
            {query.freight ? " Indicative Delhivery freight: ₹" + (Number(query.freight) / 100).toFixed(2) + "." : ""}
          </p>
        ) : null}

        <section className={styles.panel}>
          <div className={styles.row}><h3>Connection status</h3><span className={styles.tag}>{enabled ? "Enabled" : "Not enabled"}</span></div>
          <p className={styles.muted}>Environment: {settings?.environment ?? "not set"} · matching API token: {tokenPresent ? "present" : "missing"} · Scan Push secret: {webhookPresent ? "present" : "missing"}</p>
          <p className={styles.muted}>Staging and production require different API tokens. The exact pickup location must already be registered with Delhivery. Provider-side Scan Push activation is separate from deploying this webhook.</p>
          <form action={saveDelhiverySettings} className={styles.form}>
            <label className={styles.field}>Environment<select name="environment" defaultValue={settings?.environment ?? "staging"}><option value="staging">Staging / UAT</option><option value="production">Production</option></select></label>
            <label className={styles.field}>Registered pickup location<input name="pickupLocationName" defaultValue={settings?.pickup_location_name ?? ""} required maxLength={120} /></label>
            <label className={styles.field}>Origin PIN<input name="originPincode" defaultValue={settings?.origin_pincode ?? ""} inputMode="numeric" pattern="[1-9][0-9]{5}" required /></label>
            <label className={styles.field}>Origin city<input name="originCity" defaultValue={settings?.origin_city ?? ""} required maxLength={80} /></label>
            <label className={styles.field}>Origin state<input name="originState" defaultValue={settings?.origin_state ?? ""} required maxLength={80} /></label>
            <label className={styles.field}>Seller / return name<input name="sellerName" defaultValue={settings?.seller_name ?? ""} required maxLength={120} /></label>
            <label className={styles.field + " " + styles.wide}>Seller / return address<input name="sellerAddress" defaultValue={settings?.seller_address ?? ""} required maxLength={500} /></label>
            <label className={styles.field}>Seller contact<input name="sellerPhone" defaultValue={settings?.seller_phone ?? ""} inputMode="numeric" pattern="[6-9][0-9]{9}" required /></label>
            <label className={styles.field}>Packed weight (grams)<input name="packageWeightGrams" type="number" min="1" max="100000" defaultValue={settings?.package_weight_grams || ""} required /></label>
            <label className={styles.field}>Length (cm)<input name="packageLengthCm" type="number" min="0.01" max="300" step="0.01" defaultValue={settings?.package_length_cm || ""} required /></label>
            <label className={styles.field}>Width (cm)<input name="packageWidthCm" type="number" min="0.01" max="300" step="0.01" defaultValue={settings?.package_width_cm || ""} required /></label>
            <label className={styles.field}>Height (cm)<input name="packageHeightCm" type="number" min="0.01" max="300" step="0.01" defaultValue={settings?.package_height_cm || ""} required /></label>
            <label className={styles.field}>Carrier mode<select name="shippingMode" defaultValue={settings?.shipping_mode ?? "Surface"}><option>Surface</option><option>Express</option></select></label>
            <label className={styles.row + " " + styles.wide}><input type="checkbox" name="enabled" defaultChecked={settings?.enabled ?? false} /> Enable shipment creation after verifying these details</label>
            <button className={styles.button} type="submit">Save Delhivery settings</button>
          </form>
        </section>

        <section className={styles.panel}>
          <h3>PIN serviceability and freight estimate</h3>
          <p className={styles.muted}>The carrier rate estimate is informational only. Checkout continues to use the already approved PIN fee; a Delhivery quote does not silently alter customer totals.</p>
          <form action={testDelhiveryPincode} className={styles.form}>
            <label className={styles.field}>Destination PIN<input name="pincode" inputMode="numeric" pattern="[1-9][0-9]{5}" minLength={6} maxLength={6} required /></label>
            <button className={styles.buttonLight} type="submit">Check Delhivery PIN</button>
          </form>
        </section>

        <section className={styles.panel}>
          <div className={styles.row}><h3>Paid orders ready for dispatch</h3><span className={styles.tag}>{eligible.length} eligible</span></div>
          {!enabled ? <p className={styles.alert}>Creation is locked until the matching server token and owner-verified pickup/package setup are present and enabled.</p> : null}
          {!eligible.length ? <p className={styles.empty}>No paid, verified orders without an outbound shipment.</p> : null}
          <div className={styles.list}>
            {eligible.map((order) => (
              <article className={styles.subcard} key={order.id}>
                <div className={styles.row}><strong>{order.order_number}</strong><span className={styles.tag}>{order.shipping_pincode}</span></div>
                <p>{order.customer_name} · ₹{(order.total_paise / 100).toFixed(2)} · paid and verified</p>
                <form action={createDelhiveryShipment}><input type="hidden" name="orderId" value={order.id} /><button className={styles.button} disabled={!enabled}>Check PIN and create AWB</button></form>
              </article>
            ))}
          </div>
        </section>

        <section className={styles.panel}>
          <div className={styles.row}><h3>Outbound shipments</h3><span className={styles.tag}>{shipments?.length ?? 0} records</span></div>
          {!shipments?.length ? <p className={styles.empty}>No outbound shipments have been manifested.</p> : null}
          <div className={styles.list}>
            {(shipments ?? []).map((shipment) => {
              const order = orderMap.get(shipment.order_id);
              return (
                <article className={styles.subcard} key={shipment.id}>
                  <div className={styles.row}><strong>{order?.order_number ?? shipment.order_id}</strong><span className={styles.tag}>{shipment.creation_status} · {shipment.shipment_status}</span></div>
                  <p>{order?.customer_name ?? "Order"} · {order?.shipping_pincode ?? ""}</p>
                  <p>{shipment.awb ? "AWB " + shipment.awb : "AWB not available"}</p>
                  {shipment.last_error ? <p role="alert">{shipment.last_error}</p> : null}
                  {shipment.last_synced_at ? <p>Last synced: {new Date(shipment.last_synced_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p> : null}
                  <div className={styles.row}>
                    <form action={refreshDelhiveryShipment}><input type="hidden" name="shipmentId" value={shipment.id} /><button className={styles.buttonLight} disabled={!shipment.awb}>Refresh tracking</button></form>
                    <form action={downloadDelhiveryLabel}><input type="hidden" name="shipmentId" value={shipment.id} /><button className={styles.buttonLight} disabled={!shipment.awb}>Get private PDF label</button></form>
                    <form action={cancelDelhiveryShipmentAction}><input type="hidden" name="shipmentId" value={shipment.id} /><button className={styles.buttonLight} disabled={!shipment.awb || !["created", "pending", "failed"].includes(shipment.shipment_status)}>Cancel before dispatch</button></form>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
        <p className={styles.muted}>Scan Push endpoint: /api/webhooks/delhivery. Configure the exact Bearer secret through Delhivery&apos;s approved webhook onboarding process.</p>
      </main>
    </AdminWorkspaceShell>
  );
}
