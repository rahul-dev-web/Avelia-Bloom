import type { Metadata } from "next";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import { issueInvoice, retryInvoiceGeneration, saveInvoiceSettings } from "../actions";

export const metadata: Metadata = { title: "Invoices", robots: { index: false, follow: false } };
type Search = { error?: string; saved?: string };
const errorCopy: Record<string,string> = {
  "settings-input":"Check the seller name, address, email, phone and 2–12 character prefix.",
  "settings-save":"Receipt settings could not be saved.",
  "invoice_configuration_incomplete":"Save the seller's legal name, address and receipt prefix before issuing a receipt.",
  "payment_not_verified":"The order does not have a verified payment. No receipt was created.",
  "order_not_found":"The selected order was not found.",
  issue:"The receipt could not be queued. Check the order state and receipt settings.",
  "invoice-not-found":"Invoice record not found."
};
const savedCopy: Record<string,string> = {
  settings:"Receipt settings saved.", issued:"Payment receipt generated and stored.",
  queued:"Receipt record exists, but PDF generation is pending. Use Retry after resolving the issue.",
  "retry-failed":"PDF generation failed again. The error is recorded; review seller details and retry.",
  "already-issued":"This order already has an issued receipt. Duplicate issue was prevented."
};

export default async function InvoicesPage({searchParams}:{searchParams:Promise<Search>}) {
  const [{supabase},search]=await Promise.all([requireStoreAdmin(),searchParams]);
  const {data:settings}=await supabase.from("invoice_settings").select("seller_legal_name,seller_address,seller_email,seller_phone,invoice_prefix,auto_issue_enabled").eq("singleton_key",true).maybeSingle();
  const canIssueReceipt=Boolean(settings?.seller_legal_name.trim() && settings.seller_address.trim() && settings.invoice_prefix.trim());
  const {data:invoices}=await supabase.from("invoice_documents").select("id,order_id,invoice_number,document_type,status,issued_at,pdf_storage_path,generated_at,generation_error,created_at,orders(order_number,customer_name,total_paise)").order("created_at",{ascending:false}).limit(100);
  const invoicedIds=new Set((invoices??[]).map(invoice=>invoice.order_id));
  const {data:paidOrders}=await supabase.from("orders").select("id,order_number,customer_name,total_paise,created_at").eq("order_status","paid").eq("payment_status","verified").order("created_at",{ascending:false}).limit(100);
  const unbilled=(paidOrders??[]).filter(order=>!invoicedIds.has(order.id));
  const rows=await Promise.all((invoices??[]).map(async invoice=>{
    let downloadUrl:string|null=null;
    if(invoice.status==="issued"&&invoice.pdf_storage_path){
      const {data}=await supabase.storage.from("invoice-documents").createSignedUrl(invoice.pdf_storage_path,90,{download:invoice.invoice_number+".pdf"});
      downloadUrl=data?.signedUrl??null;
    }
    return {...invoice,downloadUrl};
  }));
  return <AdminWorkspaceShell activeSection="invoices">
    <main className={styles.content}>
      <section className={styles.intro}><p className="eyebrow">Order documents</p><h2>Payment receipts</h2>
        <p>Receipts are created only after a verified payment. This Phase 6 document is a non-GST payment receipt, not a GST tax invoice. Tax invoice support remains disabled until tax registration, applicable treatment and approved seller wording are confirmed.</p>
      </section>
      {search.error?<p className={styles.alert} role="alert">{errorCopy[search.error]??"The requested invoice action could not be completed."}</p>:null}
      {search.saved?<p className={styles.notice} role="status">{savedCopy[search.saved]??"Invoice operation completed."}</p>:null}
      <section className={styles.panel}><h3>Seller and receipt settings</h3>
        <p className={styles.muted}>Enter the legal seller identity exactly as it must appear on customer receipts. No GST number or tax rate is collected or inferred in this non-GST receipt flow.</p>
        <form action={saveInvoiceSettings} className={styles.form}>
          <label className={styles.field}>Seller legal name<input name="sellerLegalName" required minLength={2} maxLength={160} defaultValue={settings?.seller_legal_name??""}/></label>
          <label className={styles.field}>Receipt prefix<input name="invoicePrefix" required minLength={2} maxLength={12} pattern="[A-Za-z0-9]{2,12}" defaultValue={settings?.invoice_prefix??""}/></label>
          <label className={styles.field+" "+styles.wide}>Seller address<textarea name="sellerAddress" required minLength={5} maxLength={500} defaultValue={settings?.seller_address??""}/></label>
          <label className={styles.field}>Business email<input name="sellerEmail" type="email" maxLength={254} defaultValue={settings?.seller_email??""}/></label>
          <label className={styles.field}>Business phone<input name="sellerPhone" type="tel" maxLength={32} defaultValue={settings?.seller_phone??""}/></label>
          <label className={styles.field+" "+styles.wide}><span><input type="checkbox" name="autoIssueEnabled" defaultChecked={settings?.auto_issue_enabled??false}/> Enable automatic receipt issuance after payment verification</span></label>
          <button className={styles.button} type="submit">Save receipt settings</button>
        </form>
        {!canIssueReceipt?<p className={styles.alert}>Manual and automatic receipt issuance stay blocked until the seller legal name, address and receipt prefix are saved.</p>:!settings?.auto_issue_enabled?<p className={styles.notice}>Automatic issue is off. You can still issue a receipt manually for an individually verified order.</p>:null}
      </section>
      <section className={styles.panel}><div className={styles.row}><h3>Invoice register</h3><span className={styles.tag}>{rows.length} records</span></div>
        {!rows.length?<p className={styles.empty}>No receipts have been created. No order/payment or document data has been fabricated.</p>:
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Receipt</th><th>Order / buyer</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{rows.map(invoice=>{const order=invoice.orders;return <tr key={invoice.id}>
            <td><strong>{invoice.invoice_number}</strong><br/><span className={styles.muted}>{new Date(invoice.issued_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</span></td>
            <td>{order?.order_number??invoice.order_id}<br/><span className={styles.muted}>{order?.customer_name??"Buyer"}</span></td>
            <td>{typeof order?.total_paise==="number"?"INR "+(order.total_paise/100).toFixed(2):"—"}</td>
            <td><span className={styles.tag}>{invoice.status.replaceAll("_"," ")}</span>{invoice.generation_error?<p className={styles.muted}>Error: {invoice.generation_error}</p>:null}</td>
            <td>{invoice.status==="issued"&&invoice.downloadUrl?<a className={styles.buttonLight} href={invoice.downloadUrl}>Download PDF · 90 sec</a>:
              <form action={retryInvoiceGeneration}><input type="hidden" name="invoiceId" value={invoice.id}/><button className={styles.buttonLight} type="submit">Retry PDF generation</button></form>}</td>
          </tr>;})}</tbody></table></div>}
      </section>
      <section className={styles.panel}><h3>Verified orders without a receipt</h3>
        {!unbilled.length?<p className={styles.empty}>No verified paid orders are waiting for a receipt.</p>:
        <div className={styles.list}>{unbilled.map(order=><article className={styles.subcard} key={order.id}>
          <div className={styles.row}><strong>{order.order_number}</strong><span className={styles.tag}>Payment verified</span></div>
          <p>{order.customer_name} · INR {(order.total_paise/100).toFixed(2)}</p>
          <form action={issueInvoice}><input type="hidden" name="orderId" value={order.id}/><button className={styles.buttonLight} type="submit" disabled={!canIssueReceipt}>Issue payment receipt</button></form>
        </article>)}</div>}
      </section>
      <p className={styles.muted}>Customer access uses the order&apos;s unexpired, unrevoked secure token. Admin PDF links expire after 90 seconds. The underlying PDF remains in a private Storage bucket. Issued snapshots cannot be edited by admin users.</p>
    </main>
  </AdminWorkspaceShell>;
}
