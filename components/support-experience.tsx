"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { SiteFooter } from "./site-footer";
import { SiteHeader } from "./site-header";
import styles from "./support-experience.module.css";

type Message = { role: "assistant" | "user"; content: string };

export function SupportExperience({ enabled }: { enabled: boolean }) {
  const [messages, setMessages] = useState<Message[]>([
    { role: "assistant", content: "Hello. I can help with general Avelia Bloom information. I cannot look up orders, payments, stock or delivery status." },
  ]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  async function sendMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const message = input.trim();
    if (!enabled || !message || sending) return;
    setError("");
    setMessages((current) => [...current, { role: "user", content: message }]);
    setInput("");
    setSending(true);
    try {
      const response = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ message }),
      });
      const result = await response.json() as { reply?: string; error?: string };
      if (!response.ok || !result.reply) throw new Error(result.error || "The assistant could not reply.");
      setMessages((current) => [...current, { role: "assistant", content: result.reply! }]);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "The assistant could not reply. Please use email.");
    } finally { setSending(false); }
  }

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className={styles.page}><div className="page-width">
        <header className={styles.heading}>
          <p className="eyebrow">A little help</p>
          <h1>Support that stays close to the facts.</h1>
          <p>Ask about the brand and general store information. The assistant uses a limited approved information set; it cannot access your account or order.</p>
        </header>
        <div className={styles.layout}>
          <section className={styles.chatPanel} aria-label="Avelia support assistant">
            <div className={styles.chatHeader}>
              <div><p className="eyebrow">AVELIA BLOOM</p><h2>Ask us a question</h2></div>
              <span className={enabled ? styles.live : styles.paused}>{enabled ? "AI support" : "Not connected"}</span>
            </div>
            {!enabled ? <p className={styles.notice}>The support assistant is temporarily unavailable. You can still reach the Avelia team by email.</p> : null}
            <div className={styles.messages} aria-live="polite" aria-relevant="additions text">
              {messages.map((message, index) => (
                <article className={message.role === "user" ? styles.userMessage : styles.assistantMessage} key={`${message.role}-${index}`}>
                  <span>{message.role === "user" ? "You" : "Avelia assistant"}</span><p>{message.content}</p>
                </article>
              ))}
              {sending ? <p className={styles.typing} role="status">Avelia assistant is replying…</p> : null}
            </div>
            <form className={styles.composer} onSubmit={sendMessage}>
              <label htmlFor="support-message">Your question</label>
              <textarea id="support-message" value={input} maxLength={600} rows={3} onChange={(event) => setInput(event.target.value)} placeholder="Ask about the brand or general store information…" disabled={!enabled || sending} />
              <div className={styles.composerFooter}><span>{input.length}/600 · No chat history is saved.</span><button type="submit" disabled={!enabled || sending || input.trim().length < 2}>{sending ? "Sending…" : "Send"}</button></div>
              {error ? <p className={styles.error} role="alert">{error}</p> : null}
            </form>
          </section>
          <aside className={styles.sidePanel}>
            <p className="eyebrow">A note on privacy</p><h2>Keep personal details private.</h2>
            <p>Do not send your order number, name, address, phone number, email, payment reference, UPI ID or card details in this chat. Messages are not stored as a conversation history.</p>
            <p>The assistant cannot confirm live inventory, prices, custom quotes, delivery dates, refunds or order status.</p>
            <div className={styles.links}><Link href="/track">Track an order</Link><Link href="/faqs">Browse FAQs</Link><Link href="/contact">Contact Avelia</Link></div>
            <p className={styles.email}>Official email: <a href="mailto:aveliabloom.official@gmail.com">aveliabloom.official@gmail.com</a></p>
          </aside>
        </div>
      </div></main>
      <SiteFooter />
    </div>
  );
}
