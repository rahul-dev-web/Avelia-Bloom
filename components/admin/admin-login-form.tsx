"use client";

import { useState, type FormEvent } from "react";
import { useSearchParams } from "next/navigation";
import { createClient } from "../../lib/supabase/client";
import styles from "../../app/admin/login/admin-login.module.css";

export function AdminLoginForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const supabase = createClient();
      const origin = window.location.origin;
      const { error } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options: {
          shouldCreateUser: false,
          emailRedirectTo: origin + "/auth/callback?next=%2Fadmin",
        },
      });
      if (error) throw error;
      setStatus("If this email is a provisioned Avelia owner account, a secure sign-in link has been sent. Open the link in this same browser and device. On Android Gmail, use the message menu → Open in Chrome before completing sign-in.");
    } catch (error: unknown) {
      const authError = error as { message?: unknown; status?: unknown; code?: unknown };
      const message =
        typeof authError.message === "string" && authError.message.trim()
          ? authError.message
          : "Unknown authentication error.";
      const statusCode =
        typeof authError.status === "number" ? authError.status : undefined;
      const errorCode =
        typeof authError.code === "string" ? authError.code : undefined;

      console.warn("Avelia admin sign-in request failed", {
        status: statusCode,
        code: errorCode,
        message,
      });

      if (message.includes("Supabase browser configuration is missing")) {
        setStatus("Admin sign-in is not configured on this Cloudflare build. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY as Cloudflare build variables, then redeploy.");
      } else if (errorCode === "over_email_send_rate_limit") {
        setStatus(`Supabase blocked this email request: ${message} This can be the per-address 60-second window or the built-in SMTP project quota (currently 2 emails per hour across the entire project). Waiting 60 seconds does not reset the hourly quota.`);
      } else if (errorCode === "over_request_rate_limit") {
        setStatus(`Supabase is throttling requests from this network/IP: ${message} Stop retrying and wait several minutes before one more attempt.`);
      } else if (statusCode === 429) {
        const diagnostic = [errorCode ? `[${errorCode}]` : "", message].filter(Boolean).join(" ");
        setStatus(`Supabase returned HTTP 429: ${diagnostic}. This is not necessarily the 60-second per-email limit; check the exact Auth error and project email quota.`);
      } else {
        const diagnostic = [
          statusCode ? `HTTP ${statusCode}` : "",
          errorCode ? `[${errorCode}]` : "",
          message,
        ].filter(Boolean).join(" ");
        setStatus(`Supabase sign-in request failed: ${diagnostic}`);
      }
    } finally {
      setBusy(false);
    }
  }

  const access = params.get("access");
  const error = params.get("error");

  return (
    <>
      {access === "not-authorized" ? (
        <p className={styles.notice} role="alert">This account does not have an Avelia admin role. Access was denied.</p>
      ) : null}
      {access === "required" ? (
        <p className={styles.notice} role="status">Sign in with the provisioned owner/admin email to continue.</p>
      ) : null}
      {error === "browser-mismatch" ? (
        <p className={styles.notice} role="alert">This sign-in link was opened in a different browser or browser profile. Request a new link, then open it in the same Chrome profile where you requested it. On Android Gmail, use the message menu to open the link in Chrome before completing sign-in.</p>
      ) : null}
      {error === "configuration" ? (
        <p className={styles.notice} role="alert">Admin sign-in is temporarily unavailable because the Supabase browser/server configuration is missing.</p>
      ) : null}
      {error === "link-expired" ? (
        <p className={styles.notice} role="alert">This email link has expired or was already used. Request a fresh sign-in link.</p>
      ) : error === "invalid-link" ? (
        <p className={styles.notice} role="alert">This email link did not contain the expected secure token. Check the Supabase Magic Link email template.</p>
      ) : error ? (
        <p className={styles.notice} role="alert">The sign-in link could not be verified ({error}). Request a fresh link.</p>
      ) : null}

      <p className={styles.formStatus}>For a persistent admin session, request the link and complete it in the same browser and browser profile. If Gmail opens an in-app preview, choose Open in Chrome before tapping the sign-in link. Do not use Incognito or a different browser.</p>
      <form className={styles.loginForm} onSubmit={submit}>
        <label className={styles.field}>
          Owner email
          <input
            type="email"
            name="email"
            autoComplete="email"
            required
            maxLength={254}
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </label>
        <button className={styles.loginButton} type="submit" disabled={busy || !email.trim()}>
          {busy ? "Sending secure link…" : "Send owner sign-in link"}
        </button>
        <p className={styles.formStatus} aria-live="polite">{status}</p>
      </form>
    </>
  );
}
