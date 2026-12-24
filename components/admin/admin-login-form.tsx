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
    } catch {
      setStatus("Sign-in could not be started. Check that the owner account has been provisioned and email sign-in is enabled.");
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
      {error ? <p className={styles.notice} role="alert">The sign-in link is invalid, expired or could not be verified. Request a new link.</p> : null}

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
