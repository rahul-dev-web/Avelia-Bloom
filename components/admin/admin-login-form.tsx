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
      setStatus("If this email is a provisioned Avelia owner account, a secure sign-in link has been sent.");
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
      } else if (statusCode === 429 || errorCode === "over_request_rate_limit") {
        setStatus("Supabase temporarily rate-limited sign-in emails. Wait at least 60 seconds before requesting another link.");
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
      {error === "link-expired" ? (
        <p className={styles.notice} role="alert">This email link has expired or was already used. Request a fresh sign-in link.</p>
      ) : error === "invalid-link" ? (
        <p className={styles.notice} role="alert">This email link did not contain the expected secure token. Check the Supabase Magic Link email template.</p>
      ) : error ? (
        <p className={styles.notice} role="alert">The sign-in link could not be verified ({error}). Request a fresh link.</p>
      ) : null}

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
