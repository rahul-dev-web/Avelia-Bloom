"use client";

import Link from "next/link";
import styles from "./customer-invoice-view.module.css";

type InvoiceStatus = {
  order_number: string;
  order_status: string;
  payment_status: string;
  invoice: null | {
    invoice_number: string;
    document_type: string;
    status: string;
    issued_at: string;
  };
};

export function CustomerInvoiceView({ token, data }: { token: string; data: InvoiceStatus }) {
  const issued = data.invoice?.status === "issued";
  const pending = data.invoice?.status === "pending_pdf";
  const failed = data.invoice?.status === "failed";

  return (
    <main className={styles.page}>
      <div className="page-width">
        <p className="eyebrow">Avelia Bloom · Order documents</p>
        <h1>{data.order_number}</h1>
        <section className={styles.card}>
          <p className={styles.label}>Payment status</p>
          <strong>{data.payment_status.replaceAll("_", " ")}</strong>
          {data.payment_status !== "verified" ? (
            <p className={styles.note}>A receipt is available only after Avelia has manually verified the payment. This page does not confirm an unpaid order.</p>
          ) : null}
          {issued && data.invoice ? (
            <>
              <hr />
              <p className={styles.label}>Payment receipt</p>
              <h2>{data.invoice.invoice_number}</h2>
              <p className={styles.note}>Issued {new Date(data.invoice.issued_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
              <a className={styles.button} href={`/api/order/${encodeURIComponent(token)}/invoice`}>Download payment receipt (PDF)</a>
              <p className={styles.note}>The download link is private and expires automatically.</p>
            </>
          ) : null}
          {pending ? <p className={styles.note}>Payment is verified. Your receipt is queued for PDF generation and will appear here once it is stored.</p> : null}
          {failed ? <p className={styles.note} role="status">Payment is verified, but the receipt could not be generated yet. The Avelia team can retry it securely.</p> : null}
          {!data.invoice && data.payment_status === "verified" ? (
            <p className={styles.note}>Payment is verified. The store has not enabled automatic receipt issuance yet, so no document is available.</p>
          ) : null}
        </section>
        <Link className={styles.back} href={`/order/${encodeURIComponent(token)}`}>Back to order status</Link>
      </div>
    </main>
  );
}
