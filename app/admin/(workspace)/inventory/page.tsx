import type { Metadata } from "next";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import { adjustInventory } from "../actions";

export const metadata: Metadata = { title: "Inventory", robots: { index: false, follow: false } };

export default async function InventoryPage() {
  const { supabase } = await requireStoreAdmin();
  const [{ data: variants }, { data: movements }] = await Promise.all([
    supabase.from("product_variants").select("id,sku,label,colour,inventory_quantity,inventory_mode,low_stock_threshold,store_products(name,slug)").order("created_at", { ascending: false }),
    supabase.from("inventory_movements").select("id,variant_id,quantity_delta,quantity_before,quantity_after,reason,created_at,product_variants(label,sku)").order("created_at", { ascending: false }).limit(50),
  ]);
  return (
    <AdminWorkspaceShell activeSection="inventory">
      <main className={styles.content}>
        <section className={styles.intro}><p className="eyebrow">Stock control</p><h2>Inventory</h2><p>Every stock change uses a database transaction with before/after quantities, actor identity and an audit reason. Browser state never changes stock.</p></section>
        <section className={styles.panel}>
          <div className={styles.row}><h3>Variant balances</h3><span className={styles.tag}>{variants?.length ?? 0} variants</span></div>
          {!variants?.length ? <p className={styles.empty}>No variants exist. Create approved products and variants before adding stock.</p> : null}
          <div className={styles.list}>
            {(variants ?? []).map((variant) => (
              <article className={styles.subcard} key={variant.id}>
                <div className={styles.row}><strong>{variant.store_products?.name ?? "Product unavailable"} · {variant.label}</strong><span className={styles.tag}>{variant.inventory_quantity} on hand</span></div>
                <p>{variant.sku ?? "SKU pending"} · {variant.colour ?? "Colour pending"} · {variant.inventory_mode} · low-stock threshold {variant.low_stock_threshold}</p>
                <form action={adjustInventory} className={styles.form}>
                  <input type="hidden" name="variantId" value={variant.id} />
                  <label className={styles.field}>Quantity change (+/-)<input name="quantityDelta" type="number" step="1" required /></label>
                  <label className={styles.field}>Reason<input name="reason" minLength={3} maxLength={240} required placeholder="Opening stock, recount, damaged..." /></label>
                  <button className={styles.button} type="submit">Record adjustment</button>
                </form>
              </article>
            ))}
          </div>
        </section>
        <section className={styles.panel}>
          <h3>Inventory movement audit</h3>
          {!movements?.length ? <p className={styles.empty}>No stock movement records yet.</p> : null}
          <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Variant</th><th>Change</th><th>Before → after</th><th>Reason</th><th>Time</th></tr></thead>
            <tbody>{(movements ?? []).map((item) => <tr key={item.id}><td>{item.product_variants?.label ?? item.variant_id}</td><td>{item.quantity_delta > 0 ? "+" : ""}{item.quantity_delta}</td><td>{item.quantity_before} → {item.quantity_after}</td><td>{item.reason}</td><td>{new Date(item.created_at).toLocaleString("en-IN")}</td></tr>)}</tbody>
          </table></div>
        </section>
      </main>
    </AdminWorkspaceShell>
  );
}
