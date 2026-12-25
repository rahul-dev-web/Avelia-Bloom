import type { Metadata } from "next";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import { reviewPayment, transitionOrder } from "../actions";

export const metadata: Metadata = { title: "Orders", robots: { index: false, follow: false } };
const nextStatuses: Record<string, string[]> = {
  pending_payment: ["cancelled"], paid: ["processing", "refund_pending"],
  processing: ["shipped", "cancelled", "refund_pending"], shipped: ["delivered", "refund_pending"],
  delivered: ["refund_pending"], refund_pending: ["refunded"],
};

export default async function OrdersPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const params = await searchParams;
  const { supabase } = await requireStoreAdmin();
  const { data: orders } = await supabase.from("orders")
    .select("id,order_number,customer_name,customer_phone,customer_email,shipping_pincode,order_status,payment_status,subtotal_paise,shipping_paise,total_paise,created_at,order_items(id,product_name_snapshot,variant_label_snapshot,quantity,line_total_paise),payments(id,method,payment_status,amount_paise,reference,customer_utr,proof_storage_path,cashfree_order_id,cashfree_payment_id,cashfree_payment_status,gateway_review_required,gateway_review_reason,created_at)")
    .order("created_at", { ascending: false }).limit(50);
  const ordersWithProofs = await Promise.all((orders ?? []).map(async (order) => ({
    ...order,
    payments: await Promise.all(order.payments.map(async (payment) => {
      if (!payment.proof_storage_path) return { ...payment, proofUrl: null };
      const { data } = await supabase.storage.from("payment-proofs").createSignedUrl(payment.proof_storage_path, 90);
      return { ...payment, proofUrl: data?.signedUrl ?? null };
    })),
  })));

  return (
    <AdminWorkspaceShell activeSection="orders">
      <main className={styles.content}>
        <section className={styles.intro}><p className="eyebrow">Customer purchases</p><h2>Orders</h2><p>Customer records remain private. Cashfree payments are confirmed by signed webhooks and server-side status checks. Orders are marked paid only after provider verification and inventory reconciliation.</p></section>
        {params.error === "payment-stock-unavailable" ? <p role="alert" className={styles.alert}>Payment approval was stopped because stock is no longer available. Confirm the funds received and arrange an owner-approved refund or stock exception; do not repeatedly retry approval.</p> : null}
        {params.error === "payment-review" ? <p role="alert" className={styles.alert}>Payment review failed. Check the payment and reservation state before retrying.</p> : null}
        {!orders?.length ? <p className={styles.empty}>No orders have been placed. Checkout requires active owner-approved shipping rules and server-side Cashfree credentials.</p> : null}
        <div className={styles.list}>
          {ordersWithProofs.map((order) => (
            <article className={styles.panel} key={order.id}>
              <div className={styles.row}><h3>{order.order_number}</h3><span className={styles.tag}>{order.order_status}</span><span className={styles.tag}>Payment: {order.payment_status}</span></div>
              <p className={styles.muted}>{order.customer_name} · {order.customer_phone}{order.customer_email ? " · " + order.customer_email : ""} · PIN {order.shipping_pincode}</p>
              <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Item</th><th>Qty</th><th>Line total</th></tr></thead><tbody>
                {order.order_items.map((item) => <tr key={item.id}><td>{item.product_name_snapshot} · {item.variant_label_snapshot}</td><td>{item.quantity}</td><td>₹{(item.line_total_paise/100).toFixed(2)}</td></tr>)}
              </tbody></table></div>
              <p className={styles.muted}>Subtotal ₹{(order.subtotal_paise/100).toFixed(2)} · Shipping ₹{(order.shipping_paise/100).toFixed(2)} · Total ₹{(order.total_paise/100).toFixed(2)} · {new Date(order.created_at).toLocaleString("en-IN")}</p>
              <form action={transitionOrder} className={styles.form}>
                <input type="hidden" name="orderId" value={order.id} />
                <label className={styles.field}>Next order state<select name="nextStatus" required defaultValue=""><option value="" disabled>Choose transition</option>{(nextStatuses[order.order_status] ?? []).map((status) => <option key={status} value={status}>{status}</option>)}</select></label>
                <label className={styles.field}>Audit note<input name="note" maxLength={240} /></label>
                <button className={styles.buttonLight} type="submit">Apply transition</button>
              </form>
              <hr className={styles.divider} />
              <h4>Payment gateway</h4>
              {!order.payments.length ? <p className={styles.muted}>No payment record is attached.</p> : order.payments.map((payment) => (
                <div className={styles.subcard} key={payment.id}>
                  <p>{payment.method === "payment_gateway" ? "Cashfree" : "Legacy manual UPI"} · {payment.payment_status} · ₹{(payment.amount_paise/100).toFixed(2)}</p>
                  {payment.method === "payment_gateway" ? <p className={styles.muted}>Cashfree order: {payment.cashfree_order_id ?? "not created"} · payment attempt: {payment.cashfree_payment_id ?? payment.cashfree_payment_status ?? "not attempted"}</p> : <p className={styles.muted}>Server reference {payment.reference ?? "pending"} · customer UTR {payment.customer_utr ?? "not submitted"}</p>}
                  {payment.gateway_review_required ? <p role="alert" className={styles.alert}>Cashfree reports a successful/exceptional payment that requires owner reconciliation: {payment.gateway_review_reason ?? "Review provider event and decide fulfilment or refund."}</p> : null}
                  {payment.method === "upi_manual" && payment.proofUrl ? <p><a href={payment.proofUrl} target="_blank" rel="noreferrer">Open private payment proof (90-second link)</a></p> : null}
                  {payment.method === "upi_manual" && payment.payment_status === "submitted" ? <form action={reviewPayment} className={styles.form}>
                    <input type="hidden" name="paymentId" value={payment.id} />
                    <label className={styles.field}>Reason (optional)<input name="reason" maxLength={240} /></label>
                    <div className={styles.row}><button className={styles.button} name="decision" value="approve" type="submit">Verify payment</button><button className={styles.buttonLight} name="decision" value="reject" type="submit">Reject</button></div>
                  </form> : null}
                </div>
              ))}
            </article>
          ))}
        </div>
      </main>
    </AdminWorkspaceShell>
  );
}
