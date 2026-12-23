import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import styles from "./admin-login.module.css";

export const metadata: Metadata = {
  title: "Owner access",
  description: "Avelia Bloom private owner workspace access status.",
  robots: { index: false, follow: false },
};

export default function AdminLoginPage() {
  return (
    <main className={styles.page}>
      <section className={styles.panel} aria-labelledby="admin-access-title">
        <Link className={styles.brand} href="/" aria-label="Return to Avelia Bloom storefront">
          <Image
            src="/avelia-bloom-logo.webp"
            alt="Avelia Bloom"
            width={300}
            height={70}
            priority
          />
        </Link>

        <p className={styles.eyebrow}>Private owner workspace</p>
        <h1 id="admin-access-title">Owner access is being prepared.</h1>
        <p className={styles.intro}>
          The Avelia Bloom admin workspace will open after its Supabase backend,
          owner authentication and server-side role checks have been configured.
        </p>

        <div className={styles.status} role="status" aria-live="polite">
          <span className={styles.statusDot} aria-hidden="true" />
          <div>
            <strong>Workspace locked</strong>
            <span>Authentication is not connected yet.</span>
          </div>
        </div>

        <div className={styles.requirements}>
          <h2>What needs to happen first</h2>
          <ol>
            <li>Provision the dedicated Avelia Supabase project.</li>
            <li>Configure Supabase Auth and create the owner account.</li>
            <li>Verify the owner role on the server and through database RLS.</li>
          </ol>
        </div>

        <Link className={styles.returnLink} href="/">
          <span aria-hidden="true">←</span> Return to the storefront
        </Link>
        <p className={styles.securityNote}>
          No sign-in form is active and no admin data is exposed from this page.
        </p>
      </section>
      <footer className={styles.footer}>AVELIA BLOOM · CARRY LOVE, CARRY VIBE</footer>
    </main>
  );
}
