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
      <section className={styles.panel} aria-labelledby="admin-access-title">
        <Link className={styles.brand} href="/" aria-label="Return to Avelia Bloom storefront">
          <Image src="/avelia-bloom-logo.webp" alt="Avelia Bloom" width={300} height={70} priority />
        </Link>
        <p className={styles.eyebrow}>Private owner workspace</p>
        <h1 id="admin-access-title">Owner access.</h1>
        <p className={styles.intro}>
          Sign in with the email address provisioned for Avelia. Only accounts present in the
          database-backed owner/admin access list can open this workspace.
        </p>
        <div className={styles.status} role="status">
          <span className={styles.statusDot} aria-hidden="true" />
          <div>
            <strong>Protected by Supabase Auth and database roles</strong>
            <span>No public registration or self-promotion path is available.</span>
          </div>
        </div>
        <Suspense fallback={<p className={styles.formStatus}>Loading secure sign-in…</p>}>
          <AdminLoginForm />
        </Suspense>
        <Link className={styles.returnLink} href="/">
          <span aria-hidden="true">←</span> Return to the storefront
        </Link>
        <p className={styles.securityNote}>
          Owner accounts must be provisioned out-of-band. A valid sign-in alone does not grant admin access.
        </p>
      </section>
      <footer className={styles.footer}>AVELIA BLOOM · CARRY LOVE, CARRY VIBE</footer>
    </main>
  );
}
