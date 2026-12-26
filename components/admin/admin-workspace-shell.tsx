"use client";

import Image from "next/image";
import Link from "next/link";
import {useEffect, useRef, useState} from "react";
import type {ReactNode} from "react";
import styles from "./admin-workspace-shell.module.css";

export type AdminSection = "overview" | "products" | "inventory" | "orders" | "invoices" | "shipping" | "notifications" | "customisations" | "settings";

type NavigationItem = {id: AdminSection; name: string; detail: string; href: string};
type NavigationGroup = {label: string; items: NavigationItem[]};

const navigationGroups: NavigationGroup[] = [
  {
    label: "Workspace",
    items: [
      {id: "overview", name: "Overview", detail: "Store activity", href: "/admin"},
    ],
  },
  {
    label: "Catalogue",
    items: [
      {id: "products", name: "Products", detail: "Products, variants and media", href: "/admin/products"},
      {id: "inventory", name: "Inventory", detail: "Stock and adjustments", href: "/admin/inventory"},
    ],
  },
  {
    label: "Sales",
    items: [
      {id: "orders", name: "Orders", detail: "Customer purchases", href: "/admin/orders"},
      {id: "invoices", name: "Invoices", detail: "Issued documents", href: "/admin/invoices"},
    ],
  },
  {
    label: "Fulfilment & engagement",
    items: [
      {id: "shipping", name: "Shipping", detail: "Labels, AWB and tracking", href: "/admin/shipping"},
      {id: "notifications", name: "Notifications", detail: "Customer communication", href: "/admin/notifications"},
      {id: "customisations", name: "Customisations", detail: "Briefs and quotes", href: "/admin/customisations"},
    ],
  },
  {
    label: "Configuration",
    items: [
      {id: "settings", name: "Store settings", detail: "Store content and policies", href: "/admin/settings"},
    ],
  },
];

const sections = navigationGroups.flatMap((group) => group.items);

const iconPaths: Record<AdminSection, string[]> = {
  overview: ["M3 3h7v7H3z", "M14 3h7v7h-7z", "M14 14h7v7h-7z", "M3 14h7v7H3z"],
  products: ["M12 2 21 7l-9 5-9-5 9-5Z", "M3 7v10l9 5 9-5V7", "M12 12v10"],
  inventory: ["M4 5.5 12 2l8 3.5-8 3.5-8-3.5Z", "M4 5.5V17l8 5 8-5V5.5", "M12 9v13"],
  orders: ["M6 7h12l1 14H5L6 7Z", "M9 7V5a3 3 0 0 1 6 0v2"],
  invoices: ["M6 2h9l4 4v16H6z", "M15 2v5h4", "M9 12h6", "M9 16h6"],
  shipping: ["M3 7h11v11H3z", "M14 11h4l3 4v3h-7z", "M7 21a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z", "M18 21a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3Z"],
  notifications: ["M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Z", "M10 21h4"],
  customisations: ["M12 3 14.2 8.8 20 11l-5.8 2.2L12 19l-2.2-5.8L4 11l5.8-2.2L12 3Z", "m19 16 1 2 2 1-2 1-1 2-1-2-2-1 2-1 1-2Z"],
  settings: ["M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8Z", "M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-1.8 3.1-.2-.1a1.7 1.7 0 0 0-1.8.1l-.2.1h-3.6l-.1-.2a1.7 1.7 0 0 0-1.5-1l-.2-.1-1.8-3.1.1-.2a1.7 1.7 0 0 0-.5-1.7l-.2-.1V10l.2-.1a1.7 1.7 0 0 0 .5-1.7l-.1-.2 1.8-3.1.2.1a1.7 1.7 0 0 0 1.8-.1l.1-.1h3.6l.2.2a1.7 1.7 0 0 0 1.5 1l.2.1 1.8 3.1-.1.2a1.7 1.7 0 0 0 .5 1.7l.2.1v3.6l-.2.1Z"],
};

function NavigationIcon({name}: {name: AdminSection}) {
  return (
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.65" strokeLinecap="round" strokeLinejoin="round">
      {iconPaths[name].map((path, index) => <path d={path} key={index} />)}
    </svg>
  );
}

function NavigationLinks({activeSection, onNavigate}: {activeSection: AdminSection; onNavigate?: () => void}) {
  return (
    <nav aria-label="Owner workspace sections" className={styles.navigation}>
      {navigationGroups.map((group) => (
        <section className={styles.navigationGroup} key={group.label} aria-label={group.label}>
          <h2 className={styles.groupLabel}>{group.label}</h2>
          <ul>
            {group.items.map((item) => {
              const isActive = item.id === activeSection;
              return (
                <li key={item.id}>
                  <Link
                    className={isActive ? styles.currentItem : styles.navItem}
                    href={item.href}
                    aria-current={isActive ? "page" : undefined}
                    onClick={onNavigate}
                  >
                    <span className={styles.navIcon}><NavigationIcon name={item.id} /></span>
                    <span className={styles.navCopy}>
                      <strong>{item.name}</strong>
                      <small>{item.detail}</small>
                    </span>
                    {isActive ? <span className={styles.activeMarker} aria-hidden="true" /> : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </nav>
  );
}

function StorefrontLink({className}: {className: string}) {
  return <Link className={className} href="/">View storefront <span aria-hidden="true">↗</span></Link>;
}

function AdminWorkspaceNavigation({activeSection, activeName}: {activeSection: AdminSection; activeName: string}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const drawerRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (!mobileMenuOpen) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    drawerRef.current?.querySelector<HTMLElement>("a[href], button:not([disabled])")?.focus();

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        return;
      }
      if (event.key !== "Tab" || !drawerRef.current) return;
      const focusable = Array.from(drawerRef.current.querySelectorAll<HTMLElement>('a[href], button:not([disabled])'));
      if (!focusable.length) return;
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleKeyDown);
      menuButtonRef.current?.focus();
    };
  }, [mobileMenuOpen]);

  const closeMenu = () => setMobileMenuOpen(false);

  return (
    <>
      <aside className={styles.sidebar} aria-label="Desktop owner workspace navigation">
        <Link className={styles.brand} href="/" aria-label="Avelia Bloom storefront">
          <Image src="/avelia-bloom-wordmark.jpg" alt="Avelia Bloom" width={240} height={56} priority />
        </Link>
        <div className={styles.workspaceIdentity}>
          <span className={styles.workspaceAvatar} aria-hidden="true">A</span>
          <span><strong>Owner workspace</strong><small>Store management</small></span>
          <span className={styles.identityChevron} aria-hidden="true">⌄</span>
        </div>
        <NavigationLinks activeSection={activeSection} />
        <StorefrontLink className={styles.storefrontLink} />
        <p className={styles.sidebarFootnote}>AVELIA BLOOM · OWNER DESK</p>
      </aside>

      <div className={styles.mobileBar}>
        <Link className={styles.mobileBrand} href="/" aria-label="Avelia Bloom storefront">
          <Image src="/avelia-bloom-wordmark.jpg" alt="Avelia Bloom" width={190} height={45} priority />
        </Link>
        <div className={styles.mobileBarActions}>
          <span className={styles.mobileCurrent}>{activeName}</span>
          <button
            ref={menuButtonRef}
            type="button"
            className={styles.mobileMenuButton}
            aria-label="Open admin navigation"
            aria-controls="admin-mobile-navigation"
            aria-expanded={mobileMenuOpen}
            onClick={() => setMobileMenuOpen(true)}
          >
            <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
              <path d="M4 7h16M4 12h16M4 17h16" />
            </svg>
            <span>Menu</span>
          </button>
        </div>
      </div>

      {mobileMenuOpen ? (
        <div className={styles.mobileNavigationLayer}>
          <button type="button" className={styles.mobileScrim} aria-label="Close admin navigation" onClick={closeMenu} tabIndex={-1} />
          <aside
            id="admin-mobile-navigation"
            ref={drawerRef}
            className={styles.mobileDrawer}
            role="dialog"
            aria-modal="true"
            aria-label="Owner workspace navigation"
          >
            <div className={styles.drawerHeader}>
              <Link className={styles.brand} href="/" aria-label="Avelia Bloom storefront" onClick={closeMenu}>
                <Image src="/avelia-bloom-wordmark.jpg" alt="Avelia Bloom" width={210} height={49} />
              </Link>
              <button type="button" className={styles.drawerClose} onClick={closeMenu} aria-label="Close navigation menu">
                <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                  <path d="m6 6 12 12M18 6 6 18" />
                </svg>
              </button>
            </div>
            <div className={styles.drawerIdentity}>
              <span className={styles.workspaceAvatar} aria-hidden="true">A</span>
              <span><strong>Owner workspace</strong><small>Navigate your store operations</small></span>
            </div>
            <div className={styles.drawerBody}>
              <NavigationLinks activeSection={activeSection} onNavigate={closeMenu} />
            </div>
            <div className={styles.drawerFooter}>
              <StorefrontLink className={styles.storefrontLink} />
              <p className={styles.sidebarFootnote}>AVELIA BLOOM · OWNER DESK</p>
            </div>
          </aside>
        </div>
      ) : null}
    </>
  );
}

export function AdminWorkspaceShell({activeSection = "overview", children}: {activeSection?: AdminSection; children?: ReactNode}) {
  const active = sections.find((section) => section.id === activeSection) ?? sections[0];

  return (
    <div className={styles.frame}>
      <AdminWorkspaceNavigation activeSection={activeSection} activeName={active.name} />
      <main className={styles.main}>
        <header className={styles.topbar}>
          <div>
            <p className={styles.eyebrow}>AVELIA BLOOM / ADMIN</p>
            <h1>{active.name}</h1>
          </div>
          <span className={styles.connectedBadge} role="status"><span className={styles.connectedDot} aria-hidden="true" />Database connected</span>
        </header>
        {children ?? (
          <>
            <section className={styles.welcome} aria-labelledby="workspace-heading">
              <p className={styles.eyebrow}>THE OWNER DESK</p>
              <h2 id="workspace-heading">Your store, thoughtfully managed.</h2>
              <p>Live orders, products, inventory, invoices and communications will appear only after Supabase and owner permissions are configured and verified.</p>
            </section>
            <section className={styles.modules} aria-label="Admin modules">
              {sections.slice(1).map((section) => (
                <Link className={styles.moduleCard} href={section.href} key={section.id}>
                  <span className={styles.moduleMark} aria-hidden="true"><NavigationIcon name={section.id} /></span>
                  <h2>{section.name}</h2>
                  <p>{section.detail}</p>
                  <span className={styles.moduleStatus}>Planned · not active</span>
                </Link>
              ))}
            </section>
            <p className={styles.disclaimer}>No sample business metrics or customer records are shown. Access remains blocked until server-side Supabase Auth and RLS checks are in place.</p>
          </>
        )}
      </main>
    </div>
  );
}
