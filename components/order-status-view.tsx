"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import type { PublicOrderStatus } from "../lib/orders/read-status";
import { RazorpayPayButton } from "./razorpay-pay-button";
import { getOrderTimelineTitle } from "../lib/orders/order-timeline.mjs";
import styles from "./order-status.module.css";

export function OrderStatusView({ token, order }: { token: string; order: PublicOrderStatus }) {
  const [paymentStatus, setPaymentStatus] = useState(order.payment_status);
  const [orderStatus, setOrderStatus] = useState(order.order_status);
  const [message, setMessage] = useState("");
  const [reviewRequired, setReviewRequired] = useState(order.gateway_review_required);
  const [gatewayPaymentStatus, setGatewayPaymentStatus] = useState<string | null>(order.razorpay_payment_status);
  const [orderTimeline, setOrderTimeline] = useState(order.order_timeline);
  const [checking, setChecking] = useState(false);
  const checkingRef = useRef(false);

  const checkPaymentStatus = useCallback(async () => {
    if (checkingRef.current) return;
    checkingRef.current = true;
    setChecking(true);
    setMessage("");
    try {
      const response = await fetch("/api/razorpay/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingToken: token }),
      });
      const body = await response.json() as {
        paymentStatus?: string;
        orderStatus?: string;
        reviewRequired?: boolean;
        gatewayPaymentStatus?: string | null;
        message?: string;
        error?: string;
      };
      if (!response.ok) throw new Error(body.error ?? "Payment status could not be refreshed.");
      if (typeof body.paymentStatus === "string") setPaymentStatus(body.paymentStatus);
      if (typeof body.orderStatus === "string") setOrderStatus(body.orderStatus);
      setReviewRequired(body.reviewRequired === true);
      if (body.gatewayPaymentStatus !== undefined) setGatewayPaymentStatus(body.gatewayPaymentStatus);
      const timelineResponse = await fetch("/api/order/" + encodeURIComponent(token), { cache: "no-store" });
      if (timelineResponse.ok) {
        const timelineBody = await timelineResponse.json() as { order_timeline?: unknown };
        if (Array.isArray(timelineBody.order_timeline)) {
          const freshTimeline = timelineBody.order_timeline.flatMap((entry) => {
            if (typeof entry !== "object" || entry === null || Array.isArray(entry)) return [];
            const event = entry as Record<string, unknown>;
            if (typeof event.type !== "string" || typeof event.to_status !== "string" ||
                typeof event.description !== "string" || typeof event.at !== "string") return [];
            return [{
              type: event.type,
              from_status: typeof event.from_status === "string" ? event.from_status : null,
              to_status: event.to_status,
              description: event.description,
              at: event.at,
            }];
          });
          setOrderTimeline(freshTimeline);
        }
      }
      setMessage(body.message ?? "Payment status refreshed.");
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Payment status could not be refreshed.");
    } finally {
      checkingRef.current = false;
      setChecking(false);
    }
  }, [token]);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("razorpay_return") !== "1") return;
    const timer = window.setTimeout(() => {
      void checkPaymentStatus();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [checkPaymentStatus]);

  return (
    <main className={styles.page}>
      <div className="page-width">
        <div className={styles.heading}>
          <p className="eyebrow">Avelia Bloom · Secure order status</p>
          <h1>{order.order_number}</h1>
          <p>Created {new Date(order.created_at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</p>
        </div>
        <section className={styles.card}>
          <div className={styles.statusRow}><span>Order status</span><strong aria-live="polite">{orderStatus.replaceAll("_", " ")}</strong></div>
          <div className={styles.statusRow}><span>Payment status</span><strong aria-live="polite">{paymentStatus.replaceAll("_", " ")}</strong></div>
          <div className={styles.statusRow}><span>{paymentStatus === "pending" ? "Amount to pay" : "Order total"}</span><strong>{order.currency} {(order.total_paise / 100).toFixed(2)}</strong></div>

          {paymentStatus === "pending" && !reviewRequired && gatewayPaymentStatus !== "authorized" ? (
            <div className={styles.form}>
              <h2>Complete your payment</h2>
              <p className={styles.note}>Use the secure Razorpay checkout. You will return to this page after the payment attempt.</p>
              <RazorpayPayButton trackingToken={token} />
            </div>
          ) : null}

          {paymentStatus === "pending" && gatewayPaymentStatus === "authorized" ? (
            <p className={styles.message} role="status">Razorpay has authorised this payment and it is awaiting capture. Do not make another payment. Refresh the status shortly or contact Avelia.</p>
          ) : null}

          {paymentStatus === "pending" ? (
            <div className={styles.form}>
              <button type="button" onClick={() => void checkPaymentStatus()} disabled={checking}>
                {checking ? "Checking with Razorpay…" : "Refresh payment status"}
              </button>
              {reviewRequired ? <p className={styles.message} role="alert">Razorpay reported a payment, but the order is held for store reconciliation. Do not pay again. Contact Avelia.</p> : null}
              {message ? <p className={styles.message} role="status">{message}</p> : null}
            </div>
          ) : null}

          {paymentStatus === "verified" ? (
            <p className={styles.message} role="status">
              {reviewRequired
                ? "A payment was received, but the store needs to reconcile an additional or exceptional payment before fulfilment."
                : "Payment has been verified automatically by Razorpay. Your order is now paid."}
            </p>
          ) : null}
          {paymentStatus === "rejected" ? <p className={styles.message} role="alert">This payment attempt was rejected. Contact Avelia before starting another order.</p> : null}
        </section>

        {paymentStatus === "verified" ? (
          <section className={styles.card}>
            <h2>Payment receipt</h2>
            <p className={styles.note}>Your payment has been verified. Open the secure document page to view or download the receipt when it is ready.</p>
            <Link href={"/order/" + encodeURIComponent(token) + "/invoice"} className={styles.back}>View payment receipt</Link>
          </section>
        ) : null}

        <section className={styles.card} aria-labelledby="order-progress-heading">
          <h2 id="order-progress-heading">Order timeline</h2>
          {orderTimeline.length ? <ol className={styles.timeline} aria-label="Recorded order events">
            {orderTimeline.map((event, index) => {
              const title = getOrderTimelineTitle(event.type, event.to_status);
              if (!title) return null;
              return (
                <li className={styles.timelineEvent} key={event.type + event.at + index}>
                  <strong>{title}</strong>
                  <span>{event.description}</span>
                  <time dateTime={event.at}>{new Date(event.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</time>
                </li>
              );
            })}
          </ol> : <p className={styles.note}>Order activity will appear here as the store records updates.</p>}
        </section>
        <section className={styles.card} aria-labelledby="shipment-timeline-heading">
          <h2 id="shipment-timeline-heading">Shipment timeline</h2>
          {!order.shipments.length ? <p className={styles.note}>Shipment details will appear after a paid order is processed and a carrier event is recorded.</p> : null}
          {order.shipments.map((shipment, index) => (
            <article className={styles.shipment} key={shipment.carrier + "-" + index}>
              <div className={styles.statusRow}><span>{shipment.carrier}</span><strong>{shipment.shipment_status.replaceAll("_", " ")}</strong></div>
              {shipment.awb ? <p className={styles.shipmentAwb}>AWB: <strong>{shipment.awb}</strong>{shipment.tracking_url ? <> · <a href={shipment.tracking_url} target="_blank" rel="noopener noreferrer">Track with Delhivery</a></> : null}</p> : null}
              {shipment.events.map((event, eventIndex) => (
                <div className={styles.event} key={event.status + event.at + eventIndex}>
                  <strong>{event.status.replaceAll("_", " ")}</strong>
                  <span>{event.description}</span>
                  <time>{new Date(event.at).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })}</time>
                </div>
              ))}
            </article>
          ))}
        </section>
        <p className={styles.note}>This link reveals limited order and shipment status only. Keep it private. It does not show your name, phone number, address or payment credentials.</p>
        <Link href="/shop" className={styles.back}>Return to Avelia Bloom</Link>
      </div>
    </main>
  );
}
