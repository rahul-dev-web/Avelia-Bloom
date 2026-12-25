import type { Metadata } from "next";
import { AdminWorkspaceShell } from "../../../../components/admin/admin-workspace-shell";
import styles from "../../../../components/admin/admin-data.module.css";
import { requireStoreAdmin } from "../../../../lib/auth/admin";
import { issueInvoice, retryInvoiceGeneration, saveInvoiceSettings } from "../actions";

export const metadata: Metadata = { title: "Invoices", robots: { index: false, follow: false } };
type Search = { error?: string; saved?: string };
const errorCopy: Record<string,string> = {
  "settings-input":"Check seller identity, receipt prefix, GSTIN, State Code and tax configuration fields.",
  "gst-configuration-incomplete":"GST document mode needs verified registration details, seller state, product HSN/rates and CA-approved shipping treatment.",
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
  const {data:settings}=await supabase.from("invoice_settings").select("seller_legal_name,seller_address,seller_email,seller_phone,invoice_prefix,auto_issue_enabled,document_type,gst_registration_type,seller_gstin,seller_state_code,gst_invoice_prefix,shipping_tax_treatment,shipping_hsn_code,shipping_gst_rate,shipping_cess_rate,shipping_price_tax_mode,reverse_charge_applicable,e_invoice_status,e_invoice_required").eq("singleton_key",true).maybeSingle();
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
      <section className={styles.intro}><p className="eyebrow">Order documents</p><h2>Invoices and tax documents</h2>
        <p>Configure the seller registration mode before enabling GST documents. Payment Receipt remains the safe default. Tax Invoice and Bill of Supply must only be selected after the GST registration certificate, product classifications and tax treatment have been verified with the client’s CA.</p>
      </section>
      {search.error?<p className={styles.alert} role="alert">{errorCopy[search.error]??"The requested invoice action could not be completed."}</p>:null}
      {search.saved?<p className={styles.notice} role="status">{savedCopy[search.saved]??"Invoice operation completed."}</p>:null}
      <section className={styles.panel}><h3>Seller identity and document mode</h3>
        <p className={styles.muted}>Enter the legal seller identity exactly as registered. Keep document mode as Payment Receipt until registration type, GSTIN, state and tax treatment are CA-confirmed.</p>
        <form action={saveInvoiceSettings} className={styles.form}>
          <label className={styles.field}>Seller legal name<input name="sellerLegalName" required minLength={2} maxLength={160} defaultValue={settings?.seller_legal_name??""}/></label>
          <label className={styles.field}>Receipt prefix<input name="invoicePrefix" required minLength={2} maxLength={12} pattern="[A-Za-z0-9]{2,12}" defaultValue={settings?.invoice_prefix??""}/></label>
          <label className={styles.field+" "+styles.wide}>Seller address<textarea name="sellerAddress" required minLength={5} maxLength={500} defaultValue={settings?.seller_address??""}/></label>
          <label className={styles.field}>Business email<input name="sellerEmail" type="email" maxLength={254} defaultValue={settings?.seller_email??""}/></label>
          <label className={styles.field}>Business phone<input name="sellerPhone" type="tel" maxLength={32} defaultValue={settings?.seller_phone??""}/></label>
          <hr className={styles.divider}/>
          <h4 className={styles.wide}>GST registration and document settings</h4>
          <label className={styles.field}>Document mode<select name="documentType" defaultValue={settings?.document_type??"payment_receipt"}><option value="payment_receipt">Payment receipt (non-GST)</option><option value="tax_invoice">GST Tax Invoice (Regular scheme)</option><option value="bill_of_supply">Bill of Supply (Composition scheme)</option></select></label>
          <label className={styles.field}>GST registration type<select name="gstRegistrationType" defaultValue={settings?.gst_registration_type??"unconfirmed"}><option value="unconfirmed">Not confirmed</option><option value="regular">Regular taxpayer</option><option value="composition">Composition scheme</option></select></label>
          <label className={styles.field}>Seller GSTIN<input name="sellerGstin" maxLength={15} autoCapitalize="characters" placeholder="15-character GSTIN" defaultValue={settings?.seller_gstin??""}/></label>
          <label className={styles.field}>Seller State Code<input name="sellerStateCode" inputMode="numeric" maxLength={2} pattern="(0[1-9]|[12][0-9]|3[0-8]|97)" placeholder="e.g. 22" defaultValue={settings?.seller_state_code??""}/></label>
          <label className={styles.field}>GST invoice prefix<input name="gstInvoicePrefix" maxLength={3} pattern="[A-Za-z0-9]{2,3}" defaultValue={settings?.gst_invoice_prefix??"AVB"}/></label>
          <label className={styles.field}>Shipping tax treatment<select name="shippingTaxTreatment" defaultValue={settings?.shipping_tax_treatment??"pending_review"}><option value="pending_review">Pending CA review</option><option value="not_applicable">Not applicable (CA confirmed)</option><option value="taxable">Taxable shipping (CA confirmed)</option></select></label>
          <label className={styles.field}>Shipping HSN / SAC<input name="shippingHsnCode" maxLength={8} inputMode="numeric" pattern="[0-9]{4}([0-9]{2})?([0-9]{2})?" defaultValue={settings?.shipping_hsn_code??""}/></label>
          <label className={styles.field}>Shipping GST rate (%)<input name="shippingGstRate" type="number" min="0" max="100" step="0.01" defaultValue={settings?.shipping_gst_rate??""}/></label>
          <label className={styles.field}>Shipping cess rate (%)<input name="shippingCessRate" type="number" min="0" max="100" step="0.01" defaultValue={settings?.shipping_cess_rate??0}/></label>
          <label className={styles.field}>Shipping price treatment<select name="shippingPriceTaxMode" defaultValue={settings?.shipping_price_tax_mode??"exclusive"}><option value="exclusive">GST added to shipping</option><option value="inclusive">Shipping amount includes GST</option></select></label>
          <label className={styles.field}>Reverse charge applicable?<select name="reverseChargeApplicable" defaultValue={settings?.reverse_charge_applicable===true?"yes":settings?.reverse_charge_applicable===false?"no":""}><option value="">Unconfirmed — ask CA</option><option value="no">No</option><option value="yes">Yes</option></select></label>
          <label className={styles.field}>E-invoice / IRN applicability<select name="eInvoiceStatus" defaultValue={settings?.e_invoice_status??"unconfirmed"}><option value="unconfirmed">Unconfirmed — ask CA</option><option value="not_applicable">Not applicable (CA confirmed)</option><option value="required">Required — IRP integration needed</option></select></label>
          <label className={styles.field}>Shipping cess rate (%)<input name="shippingCessRate" type="number" min="0" max="100" step="0.01" defaultValue={settings?.shipping_cess_rate??0}/></label>
          <label className={styles.field}>Shipping price treatment<select name="shippingPriceTaxMode" defaultValue={settings?.shipping_price_tax_mode??"exclusive"}><option value="exclusive">GST added to shipping</option><option value="inclusive">Shipping price already includes tax</option></select></label>
          <label className={styles.field}>Reverse charge applicable?<select name="reverseChargeApplicable" defaultValue={settings?.reverse_charge_applicable===true?"yes":settings?.reverse_charge_applicable===false?"no":""}><option value="">Unconfirmed — ask CA</option><option value="no">No</option><option value="yes">Yes</option></select></label>
          <label className={styles.field}>E-invoice / IRN applicability<select name="eInvoiceStatus" defaultValue={settings?.e_invoice_status??"unconfirmed"}><option value="unconfirmed">Unconfirmed — ask CA</option><option value="not_applicable">Not applicable (CA confirmed)</option><option value="required">Required — IRP integration needed</option></select></label>
          <p className={styles.muted+ " "+styles.wide}>Do not guess HSN/SAC or GST rates. These must match the GST registration and CA-approved classification. If e-invoice/IRN is applicable, this app must not issue the final tax invoice until IRP integration is connected and the IRN/QR payload is stored.</p>
          <label className={styles.field+" "+styles.wide}><span><input type="checkbox" name="autoIssueEnabled" defaultChecked={settings?.auto_issue_enabled??false}/> Enable automatic document issuance after payment verification</span></label>
          <button className={styles.button} type="submit">Save invoice and GST settings</button>
        </form>
        {!canIssueReceipt?<p className={styles.alert}>Manual and automatic document issuance stay blocked until the seller legal name, address and document prefix are saved.</p>:settings?.document_type!=="payment_receipt"?<p className={styles.alert}>GST document configuration is selected. Checkout will remain blocked until every product has CA-approved tax classification and the GST checkout release is deployed.</p>:!settings?.auto_issue_enabled?<p className={styles.notice}>Automatic issue is off. You can still issue a payment receipt manually for an individually verified order.</p>:null}
      </section>
      <section className={styles.panel}><div className={styles.row}><h3>Document register</h3><span className={styles.tag}>{rows.length} records</span></div>
        {!rows.length?<p className={styles.empty}>No payment receipts or tax documents have been created. No order/payment or document data has been fabricated.</p>:
        <div className={styles.tableWrap}><table className={styles.table}><thead><tr><th>Document</th><th>Order / buyer</th><th>Amount</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>{rows.map(invoice=>{const order=invoice.orders;return <tr key={invoice.id}>
            <td><strong>{invoice.invoice_number}</strong><br/><span className={styles.muted}>{new Date(invoice.issued_at).toLocaleDateString("en-IN",{timeZone:"Asia/Kolkata"})}</span></td>
            <td>{order?.order_number??invoice.order_id}<br/><span className={styles.muted}>{order?.customer_name??"Buyer"}</span></td>
            <td>{typeof order?.total_paise==="number"?"INR "+(order.total_paise/100).toFixed(2):"—"}</td>
            <td><span className={styles.tag}>{invoice.status.replaceAll("_"," ")}</span>{invoice.generation_error?<p className={styles.muted}>Error: {invoice.generation_error}</p>:null}</td>
            <td>{invoice.status==="issued"&&invoice.downloadUrl?<a className={styles.buttonLight} href={invoice.downloadUrl}>Download PDF · 90 sec</a>:
              <form action={retryInvoiceGeneration}><input type="hidden" name="invoiceId" value={invoice.id}/><button className={styles.buttonLight} type="submit">Retry PDF generation</button></form>}</td>
          </tr>;})}</tbody></table></div>}
      </section>
      <section className={styles.panel}><h3>Verified paid orders without a document</h3>
        {!unbilled.length?<p className={styles.empty}>No verified paid orders are waiting for a receipt.</p>:
        <div className={styles.list}>{unbilled.map(order=><article className={styles.subcard} key={order.id}>
          <div className={styles.row}><strong>{order.order_number}</strong><span className={styles.tag}>Payment verified</span></div>
          <p>{order.customer_name} · INR {(order.total_paise/100).toFixed(2)}</p>
          <form action={issueInvoice}><input type="hidden" name="orderId" value={order.id}/><button className={styles.buttonLight} type="submit" disabled={!canIssueReceipt}>Issue document</button></form>
        </article>)}</div>}
      </section>
      <p className={styles.muted}>Customer access uses the order&apos;s unexpired, unrevoked secure token. Admin PDF links expire after 90 seconds. The underlying PDF remains in a private Storage bucket. Issued snapshots cannot be edited by admin users.</p>
    </main>
  </AdminWorkspaceShell>;
}
