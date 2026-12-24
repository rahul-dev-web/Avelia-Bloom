"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import styles from "./customisation-experience.module.css";

type Result = { requestCode: string } | { error: string } | null;

export function CustomisationExperience({ intakeEnabled }: { intakeEnabled: boolean }) {
  const [requestType, setRequestType] = useState("print_artwork");
  const [direction, setDirection] = useState("open");
  const [brief, setBrief] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [consent, setConsent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setResult(null);
    if (!intakeEnabled || busy) return;
    if (!email.trim() && !phone.trim()) {
      setResult({ error: "Add an email address or phone number so the team can reply." });
      return;
    }
    setBusy(true);
    try {
      const response = await fetch("/api/customisations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          requestType,
          direction,
          brief,
          customer: { name, email, phone },
          privacyConsent: consent,
        }),
      });
      const body = await response.json() as { requestCode?: string; error?: string };
      if (!response.ok || !body.requestCode) throw new Error(body.error || "The enquiry could not be submitted.");
      setResult({ requestCode: body.requestCode });
      setBrief("");
      setName("");
      setEmail("");
      setPhone("");
      setConsent(false);
    } catch (error) {
      setResult({ error: error instanceof Error ? error.message : "The enquiry could not be submitted." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className={styles.page}>
        <div className="page-width">
          <header className={styles.heading}>
            <p className="eyebrow">Vibe it your way</p>
            <h1>A starting point for your idea.</h1>
            <p>Share an idea with the Avelia team. A submitted enquiry is not a quote, production confirmation or order.</p>
          </header>
          <div className={styles.layout}>
            <section className={styles.panel}>
              <span className={styles.status}>{intakeEnabled ? "Enquiry intake open" : "Enquiry intake paused"}</span>
              <h2>Describe the direction</h2>
              {!intakeEnabled ? <p className={styles.notice}>Enquiries are paused until the owner approves the privacy notice and activates the secure intake service. No details are collected here yet.</p> : null}
              <form className={styles.form} onSubmit={submit}>
                <fieldset className={styles.fieldset} disabled={!intakeEnabled || busy}>
                  <label className={styles.field}>What are you imagining?
                    <select value={requestType} onChange={(e) => setRequestType(e.target.value)}>
                      <option value="print_artwork">Print or artwork inspiration</option>
                      <option value="colour_direction">Colour direction</option>
                      <option value="personal_message">Personal message or text idea</option>
                      <option value="other">Something else</option>
                    </select>
                  </label>
                  <label className={styles.field}>Overall feel
                    <select value={direction} onChange={(e) => setDirection(e.target.value)}>
                      <option value="open">Open to ideas</option>
                      <option value="minimal">Minimal</option>
                      <option value="bold">Bold</option>
                      <option value="soft">Soft and understated</option>
                      <option value="playful">Playful</option>
                    </select>
                  </label>
                  <label className={styles.field}>Your idea
                    <textarea value={brief} minLength={8} maxLength={600} onChange={(e) => setBrief(e.target.value)} required placeholder="Describe the mood or thought you want to explore." />
                  </label>
                  <p className={styles.hint}>{brief.length}/600 characters. Do not include payment details or sensitive personal information.</p>
                  <label className={styles.field}>Your name
                    <input value={name} onChange={(e) => setName(e.target.value)} minLength={2} maxLength={100} autoComplete="name" required />
                  </label>
                  <label className={styles.field}>Email address
                    <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} autoComplete="email" />
                  </label>
                  <label className={styles.field}>Phone number
                    <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} maxLength={20} autoComplete="tel" />
                  </label>
                  <label className={styles.consent}>
                    <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} required />
                    <span>I have read the <Link href="/privacy">Privacy information</Link> and agree that Avelia may use these details to review and respond to this enquiry.</span>
                  </label>
                  <button type="submit" disabled={!intakeEnabled || busy || brief.trim().length < 8 || name.trim().length < 2 || !consent}>
                    {busy ? "Sending…" : "Send customisation enquiry"}
                  </button>
                </fieldset>
                {result && "requestCode" in result ? <p className={styles.success} role="status">Enquiry received. Reference: <strong>{result.requestCode}</strong>. This is not an accepted quote or order.</p> : null}
                {result && "error" in result ? <p className={styles.error} role="alert">{result.error}</p> : null}
              </form>
            </section>
            <aside className={styles.panel}>
              <p className="eyebrow">Before you begin</p>
              <h2>Ideas first. Confirmations later.</h2>
              <p>Available personalisation, custom price, production capacity and lead time must be confirmed by the Avelia team for each request.</p>
              <p>Reference-file uploads are not enabled. Please do not send confidential artwork or identity documents until a secure upload process is published.</p>
            </aside>
          </div>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
