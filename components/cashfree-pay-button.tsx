"use client";

import Script from "next/script";
import { useRouter } from "next/navigation";
import { useState } from "react";

type CashfreeCheckoutResult = {
  error?: unknown;
  redirect?: boolean;
  paymentDetails?: { paymentMessage?: string };
};

declare global {
  interface Window {
    Cashfree?: (options: { mode: "sandbox" | "production" }) => {
      checkout: (options: { paymentSessionId: string; redirectTarget: "_self" }) => Promise<CashfreeCheckoutResult>;
    };
  }
}

export function CashfreePayButton({ trackingToken }: { trackingToken: string }) {
  const router = useRouter();
  const [sdkReady, setSdkReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function startPayment() {
    if (busy) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/cashfree/session", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ trackingToken }),
      });
      const body = await response.json() as {
        paymentSessionId?: string;
        mode?: "sandbox" | "production";
        error?: string;
      };
      if (!response.ok || !body.paymentSessionId || !body.mode) {
        throw new Error(body.error ?? "Secure payment session could not be prepared.");
      }
      if (!window.Cashfree) throw new Error("Cashfree checkout is still loading. Try again.");

      const cashfree = window.Cashfree({ mode: body.mode });
      const result = await cashfree.checkout({ paymentSessionId: body.paymentSessionId, redirectTarget: "_self" });

      if (result?.error) {
        setMessage("Cashfree could not open the payment page. You can safely retry.");
        setBusy(false);
        return;
      }

      if (result?.paymentDetails) {
        const verify = await fetch("/api/cashfree/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ trackingToken }),
        });
        if (verify.ok) {
          const state = await verify.json() as { paymentStatus?: string; reviewRequired?: boolean };
          if (state.paymentStatus === "verified" || state.reviewRequired) {
            router.push("/order/" + encodeURIComponent(trackingToken) + "?cashfree_return=1");
            return;
          }
        }
      }
    } catch (cause) {
      setMessage(cause instanceof Error ? cause.message : "Secure payment could not be started.");
    }
    setBusy(false);
  }

  return (
    <section aria-label="Secure Cashfree payment">
      <Script
        src="https://sdk.cashfree.com/js/v3/cashfree.js"
        strategy="afterInteractive"
        onReady={() => setSdkReady(true)}
        onError={() => setMessage("Cashfree checkout could not be loaded. Refresh the page and try again.")}
      />
      <button className="button button-dark" type="button" onClick={startPayment} disabled={!sdkReady || busy}>
        {busy ? "Opening secure checkout…" : sdkReady ? "Pay securely with Cashfree" : "Loading secure checkout…"}
      </button>
      {message ? <p role="status" style={{ marginTop: "0.8rem", fontSize: "0.78rem" }}>{message}</p> : null}
      <p style={{ marginTop: "0.8rem", color: "var(--muted)", fontSize: "0.72rem", lineHeight: 1.7 }}>
        Your order is marked paid only after Avelia verifies the payment directly with Cashfree.
      </p>
    </section>
  );
}
