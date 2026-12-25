import type { Metadata } from "next";
import Link from "next/link";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import { reviewPayment, transitionOrder } from "../actions";

export const metadata: Metadata = { title: "Orders", robots: { index: false, follow: false } };

const PAGE_SIZE = 20;
const orderStatuses = ["pending_payment", "paid", "processing", "shipped", "delivered", "cancelled", "refund_pending", "refunded"];
const paymentStatuses = ["pending", "submitted", "verified", "rejected", "refunded"];
const nextStatuses: Record<string, string[]> = {
  pending_payment: ["cancelled"], paid: ["processing", "refund_pending"],
  processing: ["shipped", "cancelled", "refund_pending"], shipped: ["delivered", "refund_pending"],
  delivered: ["refund_pending"], refund_pending: ["refunded"],
};
type SearchParams = Promise<{ q?: string; status?: string; payment?: string; page?: string; error?: string; saved?: string }>;

export default async function OrdersPage({ searchParams }: { searchParams: SearchParams }) {
  const { supabase } = await requireStoreAdmin();
  const params = await searchParams;
  const queryText = (params.q ?? "").trim().slice(0, 60);
  const orderTerm = queryText.replace(/[^a-zA-Z0-9_-]/g, "");
  const phoneTerm = queryText.replace(/\D/g, "");
  const status = orderStatuses.includes(params.status ?? "") ? params.status! : "";
  const payment = paymentStatuses.includes(params.payment ?? "") ? params.payment! : "";
  const parsedPage = Number.parseInt(params.page ?? "1", 10);
  const requestedPage = Number.isSafeInteger(parsedPage) && parsedPage > 0 ? Math.min(parsedPage, 10000) : 1;

  let countQuery = supabase.from("orders").select("id", { count: "exact", head: true });
  if (orderTerm && phoneTerm.length >= 4) countQuery = countQuery.or(`order_number.ilike.%${orderTerm}%,customer_phone.ilike.%${phoneTerm}%`);
  else if (orderTerm) countQuery = countQuery.ilike("order_number", `%${orderTerm}%`);
  else if (phoneTerm.length >= 4) countQuery = countQuery.ilike("customer_phone", `%${phoneTerm}%`);
  if (status) countQuery = countQuery.eq("order_status", status);
  if (payment) countQuery = countQuery.eq("payment_status", payment);
  const { count, error: countError } = await countQuery;
  const totalCount = count ?? 0;
  const pageCount = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const currentPage = Math.min(requestedPage, pageCount);

  let ordersQuery = supabase.from("orders").select(
    "id,order_number,customer_name,customer_phone,customer_email,shipping_pincode,order_status,payment_status,subtotal_paise,shipping_paise,total_paise,created_at,order_items(id,product_name_snapshot,variant_label_snapshot,quantity,line_total_paise),payments(id,method,payment_status,amount_paise,reference,customer_utr,proof_storage_path,razorpay_order_id,razorpay_payment_id,razorpay_payment_status,gateway_review_required,gateway_review_reason,created_at)"
  );
  if (orderTerm && phoneTerm.length >= 4) ordersQuery = ordersQuery.or(`order_number.ilike.%${orderTerm}%,customer_phone.ilike.%${phoneTerm}%`);
  else if (orderTerm) ordersQuery = ordersQuery.ilike("order_number", `%${orderTerm}%`);
  else if (phoneTerm.length >= 4) ordersQuery = ordersQuery.ilike("customer_phone", `%${phoneTerm}%`);
  if (status) ordersQuery = ordersQuery.eq("order_status", status);
  if (payment) ordersQuery = ordersQuery.eq("payment_status", payment);
  const { data: orders, error: ordersError } = await ordersQuery
    .order("created_at", { ascending: false })
    .range((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE - 1);

  const orderIds = (orders ?? []).map((order) => order.id);
  const { data: statusEvents } = orderIds.length
    ? await supabase.from("order_status_events")
      .select("id,order_id,event_type,from_status,to_status,event_description,event_at")
      .in("order_id", orderIds)
      .order("event_at", { ascending: true })
    : { data: [] };
  const eventsByOrder = new Map<string, Array<{
    id: string; order_id: string; event_type: string; from_status: string | null;
    to_status: string; event_description: string; event_at: string;
  }>>();
  for (const event of statusEvents ?? []) {
    const existing = eventsByOrder.get(event.order_id) ?? [];
    existing.push(event);
    eventsByOrder.set(event.order_id, existing);
  }

  const ordersWithProofs = await Promise.all((orders ?? []).map(async (order) => ({
    ...order,
    payments: await Promise.all(order.payments.map(async (payment) => {
      if (!payment.proof_storage_path) return { ...payment, proofUrl: null };
      const { data } = await supabase.storage.from("payment-proofs").createSignedUrl(payment.proof_storage_path, 90);
      return { ...payment, proofUrl: data?.signedUrl ?? null };
    })),
  })));

  function pageUrl(pageNumber: number) {
    const next = new URLSearchParams();
    if (queryText) next.set("q", queryText);
    if (status) next.set("status", status);
    if (payment) next.set("payment", payment);
    next.set("page", String(pageNumber));
    return "/admin/orders?" + next.toString();
  }

  const errorMessages: Record<string, string> = {
    "payment-stock-unavailable": "Payment approval was stopped because stock is no longer available. Reconcile received funds and arrange an owner-approved refund or stock exception.",
    "payment-review": "Payment review failed. Check the payment and reservation state before retrying.",
    "order-transition": "The order status could not be changed. Refresh the order and check the allowed transition.",
  };

  return (
    <AdminWorkspaceShell activeSection="orders">
      <main className={styles.content}>
        <section className={styles.intro}>
          <p className="eyebrow">Customer purchases</p>
          <h2>Orders</h2>
          <p>Search by order number or customer phone. Filter by order and payment status. Customer records remain visible only inside the protected Owner Workspace.</p>
        </section>
        {params.saved === "order" || params.saved === "payment" ? <p className={styles.notice} role="status">Order update saved.</p> : null}
        {params.error && errorMessages[params.error] ? <p className={styles.alert} role="alert">{errorMessages[params.error]}</p> : null}
        {countError || ordersError ? <p className={styles.alert} role="alert">Orders could not be loaded. Refresh the page or try the filters again.</p> : null}

        <section className={styles.panel} aria-label="Order search and filters">
          <form method="get" action="/admin/orders" className={styles.form} role="search">
            <label className={styles.field}>Order number or customer phone
              <input name="q" type="search" maxLength={60} value={queryText} placeholder="Search order number or phone" />
            </label>
            <label className={styles.field}>Order status
              <select name="status" defaultValue={status}>
                <option value="">All order statuses</option>
                {orderStatuses.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
              </select>
            </label>
            <label className={styles.field}>Payment status
              <select name="payment" defaultValue={payment}>
                <option value="">All payment statuses</option>
                {paymentStatuses.map((value) => <option key={value} value={value}>{value.replaceAll("_", " ")}</option>)}
              </select>
            </label>
            <div className={styles.row}>
              <button className={styles.button} type="submit">Apply filters</button>
              <Link className={styles.buttonLight} href="/admin/orders">Clear filters</Link>
            </div>
          </form>
        </section>

        <div className={styles.row} aria-live="polite" aria-atomic="true">
          <p className={styles.muted}>{totalCount} matching orders · Page {currentPage} of {pageCount}</p>
        </div>
        {!orders?.length ? <p className={styles.empty}>No matching orders on this page. Adjust the search or filters. Orders appear here after a customer completes checkout.</p> : null}

        <div className={styles.list} aria-label="Orders">
          {ordersWithProofs.map((order) => {
            const events = eventsByOrder.get(order.id) ?? [];
            return (
              <article className={styles.panel} key={order.id}>
                <div className={styles.row}>
                  <h3>{order.order_number}</h3>
                  <span className={styles.tag}>{order.order_status.replaceAll("_", " ")}</span>
                  <span className={styles.tag}>Payment: {order.payment_status}</span>
                </div>
                <p className={styles.muted}>{order.customer_name} · {order.customer_phone}{order.customer_email ? " · " + order.customer_email : ""} · PIN {order.shipping_pincode}</p>
                <div className={styles.tableWrap}>
                  <table className={styles.table}>
                    <caption className={styles.muted}>Items in order {order.order_number}</caption>
                    <thead><tr><th scope="col">Item</th><th scope="col">Qty</th><th scope="col">Line total</th></tr></thead>
                    <tbody>{order.order_items.map((item) => (
                      <tr key={item.id}><td>{item.product_name_snapshot} · {item.variant_label_snapshot}</td><td>{item.quantity}</td><td>₹{(item.line_total_paise / 100).toFixed(2)}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
                <p className={styles.muted}>Subtotal ₹{(order.subtotal_paise / 100).toFixed(2)} · Shipping ₹{(order.shipping_paise / 100).toFixed(2)} · Total ₹{(order.total_paise / 100).toFixed(2)} · {new Date(order.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>

                <details className={styles.orderTimeline}>
                  <summary>Order timeline ({events.length} events)</summary>
                  {events.length ? <ol aria-label={`Status events for ${order.order_number}`}>
                    {events.map((event) => (
                      <li key={event.id}>
                        <strong>{event.event_type.replaceAll("_", " ")} · {event.to_status.replaceAll("_", " ")}</strong>
                        <span>{event.event_description}</span>
                        <time dateTime={event.event_at}>{new Date(event.event_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</time>
                      </li>
                    ))}
                  </ol> : <p className={styles.muted}>No persisted status events are recorded for this order yet.</p>}
                </details>

                <form action={transitionOrder} className={styles.form}>
                  <input type="hidden" name="orderId" value={order.id} />
                  <label className={styles.field}>Next order state
                    <select name="nextStatus" required defaultValue="">
                      <option value="" disabled>Choose transition</option>
                      {(nextStatuses[order.order_status] ?? []).map((nextStatus) => <option key={nextStatus} value={nextStatus}>{nextStatus.replaceAll("_", " ")}</option>)}
                    </select>
                  </label>
                  <label className={styles.field}>Audit note<input name="note" maxLength={240} /></label>
                  <button className={styles.buttonLight} type="submit" disabled={!(nextStatuses[order.order_status] ?? []).length}>Apply transition</button>
                </form>
                <hr className={styles.divider} />
                <h4>Payment gateway</h4>
                {!order.payments.length ? <p className={styles.muted}>No payment record is attached.</p> : order.payments.map((payment) => (
                  <div className={styles.subcard} key={payment.id}>
                    <p>{payment.method === "payment_gateway" ? "Razorpay" : "Legacy manual UPI"} · {payment.payment_status} · ₹{(payment.amount_paise / 100).toFixed(2)}</p>
                    {payment.method === "payment_gateway" ? <p className={styles.muted}>Razorpay order: {payment.razorpay_order_id ?? "not created"} · payment attempt: {payment.razorpay_payment_id ?? payment.razorpay_payment_status ?? "not attempted"}</p> : <p className={styles.muted}>Server reference {payment.reference ?? "pending"} · customer UTR {payment.customer_utr ?? "not submitted"}</p>}
                    {payment.gateway_review_required ? <p role="alert" className={styles.alert}>Razorpay reports a successful/exceptional payment that requires owner reconciliation: {payment.gateway_review_reason ?? "Review provider event and decide fulfilment or refund."}</p> : null}
                    {payment.method === "upi_manual" && payment.proofUrl ? <p><a href={payment.proofUrl} target="_blank" rel="noreferrer">Open private payment proof (90-second link)</a></p> : null}
                    {payment.method === "upi_manual" && payment.payment_status === "submitted" ? <form action={reviewPayment} className={styles.form}>
                      <input type="hidden" name="paymentId" value={payment.id} />
                      <label className={styles.field}>Reason (optional)<input name="reason" maxLength={240} /></label>
                      <div className={styles.row}>
                        <button className={styles.button} name="decision" value="approve" type="submit">Verify payment</button>
                        <button className={styles.buttonLight} name="decision" value="reject" type="submit">Reject</button>
                      </div>
                    </form> : null}
                  </div>
                ))}
              </article>
            );
          })}
        </div>

        {pageCount > 1 ? <nav className={styles.pagination} aria-label="Orders pages">
          <Link href={pageUrl(Math.max(1, currentPage - 1))} aria-disabled={currentPage === 1} tabIndex={currentPage === 1 ? -1 : undefined}>Previous</Link>
          <span aria-current="page">Page {currentPage} of {pageCount}</span>
          <Link href={pageUrl(Math.min(pageCount, currentPage + 1))} aria-disabled={currentPage === pageCount} tabIndex={currentPage === pageCount ? -1 : undefined}>Next</Link>
        </nav> : null}
      </main>
    </AdminWorkspaceShell>
  );
}
