"use client";

import Image from "next/image";
import Link from "next/link";
import styles from "./admin-workspace-shell.module.css";

const sections = [
  { name: "Overview", detail: "Store activity" },
  { name: "Products", detail: "Catalogue and variants" },
  { name: "Inventory", detail: "Stock and adjustments" },
  { name: "Orders", detail: "Customer purchases" },
  { name: "Store settings", detail: "Content and payments" },
];

export function AdminWorkspaceShell() {
  return (
    <div className={styles.frame}>
      <aside className={styles.sidebar} aria-label="Owner workspace navigation">
        <Link className={styles.brand} href="/" aria-label="Avelia Bloom storefront">
          <Image
            src="/avelia-bloom-logo.webp"
            alt="Avelia Bloom"
            width={240}
            height={56}
          />
        </Link>
        <p className={styles.sidebarLabel}>OWNER WORKSPACE</p>
        <nav>
          <ul className={styles.navigation}>
            {sections.map((section, index) => (
              <li key={section.name}>
                <span
                  className={index === 0 ? styles.currentItem : styles.navItem}
                  aria-current={index === 0 ? "page" : undefined}
                >
                  <strong>{section.name}</strong>
                  <small>{section.detail}</small>
                </span>
              </li>
            ))}
          </ul>
        </nav>
        <Link className={styles.storefrontLink} href="/">
          View storefront <span aria-hidden="true">↗</span>
        </Link>
      </aside>

      <main className={styles.main}>
        <header className={styles.topbar}>
          <div>
            <p className={styles.eyebrow}>AVELIA BLOOM / ADMIN</p>
            <h1>Overview</h1>
          </div>
          <span className={styles.lockedBadge}>Backend not connected</span>
        </header>

        <section className={styles.welcome} aria-labelledby="workspace-heading">
          <p className={styles.eyebrow}>THE OWNER DESK</p>
          <h2 id="workspace-heading">Your store, thoughtfully managed.</h2>
          <p>
            This is the planned workspace structure. Live orders, products,
            inventory and settings will appear only after Supabase and owner
            permissions are configured and verified.
          </p>
        </section>

        <section className={styles.modules} aria-label="Planned admin modules">
          {sections.slice(1).map((section) => (
            <article className={styles.moduleCard} key={section.name}>
              <span className={styles.moduleMark} aria-hidden="true">—</span>
              <h2>{section.name}</h2>
              <p>{section.detail}</p>
              <span className={styles.moduleStatus}>Planned · not active</span>
            </article>
          ))}
        </section>

        <p className={styles.disclaimer}>
          This workspace scaffold contains no sample business metrics or customer
          records. Access remains blocked until server-side Supabase Auth and RLS
          checks are in place.
        </p>
      </main>
    </div>
  );
}
