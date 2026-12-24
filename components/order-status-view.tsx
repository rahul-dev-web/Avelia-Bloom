"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import type { PublicOrderStatus } from "../lib/orders/read-status";
import styles from "./order-status.module.css";

export function OrderStatusView({ token, order }: { token: string; order: PublicOrderStatus }) {
  const [paymentStatus, setPaymentStatus] = useState(order.payment_status);
  const [utr, setUtr] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submitReference(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/payment-reference", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingToken: token, utr: utr.trim().toUpperCase() }),
      });
      const body = await response.json() as { error?: string; paymentStatus?: string };
      if (!response.ok) throw new Error(body.error ?? "Reference could not be submitted.");
      setPaymentStatus(body.paymentStatus ?? "submitted");
      setMessage("UTR submitted for manual verification. Your order remains unpaid until Avelia verifies it.");
      setUtr("");
    } catch {
      setMessage("UTR could not be submitted. Check the reference and try again.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className={styles.page}>
      <div className="page-width">
        <div className={styles.heading}>
          <p className="eyebrow">Avelia Bloom · Secure order status</p>
          <h1>{order.order_number}</h1>
          <p>Created {new Date(order.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
        </div>
        <section className={styles.card}>
          <div className={styles.statusRow}><span>Order status</span><strong>{order.order_status.replaceAll("_", " ")}</strong></div>
          <div className={styles.statusRow}><span>Payment status</span><strong>{paymentStatus.replaceAll("_", " ")}</strong></div>
          {(paymentStatus === "pending" || paymentStatus === "rejected") ? (
            <form className={styles.form} onSubmit={submitReference}>
              <h2>Submit UPI reference</h2>
              <label>12-digit or bank-provided UTR / reference
                <input value={utr} onChange={(event) => setUtr(event.target.value)} minLength={6} maxLength={40} pattern="[A-Za-z0-9-]{6,40}" required />
              </label>
              <button type="submit" disabled={busy}>{busy ? "Submitting…" : "Submit for verification"}</button>
              <p className={styles.note}>Submitting a UTR does not mark the order paid. An admin must verify it against the bank/UPI account.</p>
              {message ? <p className={styles.message} role="status">{message}</p> : null}
            </form>
          ) : null}
          {paymentStatus === "submitted" ? <p className={styles.note} role="status">Your payment reference is waiting for manual verification. Do not pay again unless Avelia contacts you.</p> : null}
        </section>
        <section className={styles.card}>
          <h2>Shipment timeline</h2>
          {!order.shipments.length ? <p className={styles.note}>Shipment details will appear after a paid order is processed and a carrier event is recorded.</p> : null}
          {order.shipments.map((shipment, index) => (
            <div className={styles.shipment} key={shipment.carrier + "-" + index}>
              <div className={styles.statusRow}><span>{shipment.carrier}</span><strong>{shipment.shipment_status.replaceAll("_", " ")}</strong></div>
              {shipment.events.map((event, eventIndex) => (
                <div className={styles.event} key={event.status + event.at + eventIndex}>
                  <strong>{event.status.replaceAll("_", " ")}</strong>
                  <span>{event.description}</span>
                  <time>{new Date(event.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</time>
                </div>
              ))}
            </div>
          ))}
        </section>
        <p className={styles.note}>This link reveals limited order and shipment status only. Keep it private. It does not show your name, phone number, address, UTR or payment proof.</p>
        <Link href="/shop" className={styles.back}>Return to Avelia Bloom</Link>
      </div>
    </main>
  );
}
