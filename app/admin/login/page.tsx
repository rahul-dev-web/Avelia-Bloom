import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { Suspense } from "react";
import { AdminLoginForm } from "../../../components/admin/admin-login-form";
import styles from "./admin-login.module.css";

export const metadata: Metadata = {
  title: "Owner access",
  description: "Avelia Bloom private owner workspace access.",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <main className={styles.page}>
      <section className={styles.storyPanel} aria-label="Avelia Bloom owner workspace">
        <Link className={styles.brand} href="/" aria-label="Return to Avelia Bloom storefront">
          <Image src="/avelia-bloom-wordmark.jpg" alt="Avelia Bloom" width={320} height={77} priority sizes="(max-width: 760px) 190px, 230px" />
        </Link>

        <div className={styles.storyContent}>
          <p className={styles.storyEyebrow}>THE OWNER DESK</p>
          <h1>Thoughtful work. A well-run store.</h1>
          <p>One considered space to look after Avelia Bloom — from products and stock to orders and delivery.</p>
        </div>

        <div className={styles.storyFoot}>
          <span>PRIVATE WORKSPACE</span>
          <span>Carry love. Carry vibe.</span>
        </div>
      </section>

      <section className={styles.accessPanel} aria-labelledby="admin-access-title">
        <div className={styles.accessCard}>
          <div className={styles.accessHeading}>
            <p className={styles.eyebrow}>OWNER ACCESS</p>
            <h2 id="admin-access-title">Welcome back.</h2>
            <p className={styles.intro}>Enter your approved owner email and we’ll send you a secure sign-in link.</p>
          </div>

          <div className={styles.status} role="status">
            <span className={styles.statusIcon} aria-hidden="true">✓</span>
            <div>
              <strong>Private by design</strong>
              <span>Only provisioned owner and admin accounts can continue.</span>
            </div>
          </div>

          <Suspense fallback={<p className={styles.formStatus}>Preparing secure sign-in…</p>}>
            <AdminLoginForm />
          </Suspense>

          <Link className={styles.returnLink} href="/">
            <span aria-hidden="true">←</span> Back to the storefront
          </Link>

          <p className={styles.securityNote}>Your sign-in link is personal. Keep it private and open it in the same browser where you requested it.</p>
        </div>
        <footer className={styles.footer}>© {new Date().getFullYear()} AVELIA BLOOM</footer>
      </section>
    </main>
  );
}
