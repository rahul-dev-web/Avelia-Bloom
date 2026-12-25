"use client";

import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";

type RazorpayCheckoutResponse = {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
};

type RazorpayCheckoutFailure = {
  error?: { description?: string };
};

type RazorpayOptions = {
  key: string;
  order_id: string;
  amount: number;
  currency: string;
  name: string;
  description: string;
  prefill: { name: string; contact: string; email?: string };
  notes: { order_number: string };
  theme: { color: string };
  handler: (response: RazorpayCheckoutResponse) => void | Promise<void>;
  modal: { ondismiss: () => void };
};

declare global {
  interface Window {
    Razorpay?: new (options: RazorpayOptions) => {
      open: () => void;
      on: (event: string, handler: (response: RazorpayCheckoutFailure) => void) => void;
    };
  }
}

export function RazorpayPayButton({ trackingToken }: { trackingToken: string }) {
  const router = useRouter();
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function startPayment() {
    if (busy) return;
    setBusy(true);
    setMessage("");

    try {
      const response = await fetch("/api/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingToken }),
      });
      const body = await response.json() as {
        keyId?: string;
        orderId?: string;
        amountPaise?: number;
        currency?: string;
        orderNumber?: string;
        prefill?: { name: string; contact: string; email?: string };
        error?: string;
        code?: string;
      };
      if (!response.ok) {
        if (body.code === "PAYMENT_CONFIRMATION_PENDING" || body.code === "PAYMENT_AUTHORIZATION_PENDING") {
          router.push("/order/" + encodeURIComponent(trackingToken) + "?razorpay_return=1");
          return;
        }
        throw new Error(body.error ?? "Secure Razorpay order could not be prepared.");
      }
      if (!body.keyId || !body.orderId || !body.amountPaise || !body.prefill || !body.orderNumber) {
        throw new Error(body.error ?? "Secure Razorpay order could not be prepared.");
      }
      if (!window.Razorpay) throw new Error("Razorpay Checkout is still loading. Try again.");

      const checkout = new window.Razorpay({
        key: body.keyId,
        order_id: body.orderId,
        amount: body.amountPaise,
        currency: body.currency ?? "INR",
        name: "Avelia Bloom",
        description: "Order " + body.orderNumber,
        prefill: body.prefill,
        notes: { order_number: body.orderNumber },
        theme: { color: "#492B1F" },
        handler: async (result) => {
          try {
            const verify = await fetch("/api/razorpay/verify", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                trackingToken,
                razorpay_payment_id: result.razorpay_payment_id,
                razorpay_order_id: result.razorpay_order_id,
                razorpay_signature: result.razorpay_signature,
              }),
            });
            const state = await verify.json() as {
              paymentStatus?: string;
              reviewRequired?: boolean;
              message?: string;
              error?: string;
            };
            if (state.paymentStatus === "verified" || state.reviewRequired ||
                state.message?.toLowerCase().includes("authorised")) {
              router.push("/order/" + encodeURIComponent(trackingToken) + "?razorpay_return=1");
              return;
            }
            setMessage(state.error ?? state.message ?? "Payment result received. Refresh the order status before trying again.");
          } catch {
            setMessage("Razorpay returned a payment result, but the store could not refresh it yet. Do not pay again; refresh the order status.");
          }
          setBusy(false);
        },
        modal: {
          ondismiss: () => {
            setBusy(false);
            setMessage("Checkout was closed. If you completed a payment, refresh the order status before retrying.");
          },
        },
      });

      checkout.on("payment.failed", () => {
        setBusy(false);
        setMessage("The payment attempt failed. You can retry securely from this order page.");
      });
      checkout.open();
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Secure payment could not be started.");
      setBusy(false);
    }
  }

  return (
    <section aria-label="Secure Razorpay payment">
      <Script
        src="https://checkout.razorpay.com/v1/checkout.js"
        strategy="afterInteractive"
        onReady={() => setSdkReady(true)}
        onError={() => setMessage("Razorpay Checkout could not be loaded. Refresh the page and try again.")}
      />
      <button className="button button-dark" type="button" onClick={startPayment} disabled={!sdkReady || busy}>
        {busy ? "Opening secure checkout…" : sdkReady ? "Pay securely with Razorpay" : "Loading secure checkout…"}
      </button>
      {message ? <p role="status" style={{ marginTop: "0.8rem", fontSize: "0.78rem" }}>{message}</p> : null}
      <p style={{ marginTop: "0.8rem", color: "var(--muted)", fontSize: "0.72rem", lineHeight: 1.7 }}>
        Your order is marked paid only after Avelia verifies the captured payment directly with Razorpay.
      </p>
    </section>
  );
}
