"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import type { CollectionDefinition } from "../lib/catalogue";
import { CartHeaderLink } from "./cart-header-link";
import { HeaderSearchForm } from "./header-search-form";

type NavigationLink = { label: string; href: string };

export function MobileMenu({
  collections,
  informationNavigation,
}: {
  collections: CollectionDefinition[];
  informationNavigation: NavigationLink[];
}) {
  const menuRef = useRef<HTMLDetailsElement>(null);
  const closeRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    function closeOnOutsidePointer(event: PointerEvent) {
      const menu = menuRef.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    }

    function handleKeys(event: KeyboardEvent) {
      const menu = menuRef.current;
      if (!menu?.open) return;
      if (event.key === "Escape") {
        menu.open = false;
        menu.querySelector("summary")?.focus();
        return;
      }
      if (event.key !== "Tab") return;
      const panel = menu.querySelector<HTMLElement>(".mobile-menu-panel");
      const focusable = Array.from(panel?.querySelectorAll<HTMLElement>('a[href], button:not([disabled]), input:not([disabled])') ?? []);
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
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", handleKeys);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", handleKeys);
    };
  }, []);

  function closeMenu() {
    if (menuRef.current) menuRef.current.open = false;
  }

  return (
    <details className="mobile-menu" ref={menuRef} onToggle={() => {
      if (menuRef.current?.open) requestAnimationFrame(() => closeRef.current?.focus());
    }}>
      <summary aria-controls="mobile-navigation-panel" aria-label="Open navigation menu">
        <span className="mobile-menu-word">Menu</span>
        <span className="menu-mark" aria-hidden="true"><i /><i /></span>
      </summary>
      <button type="button" className="mobile-menu-scrim" aria-label="Close navigation" onClick={closeMenu} tabIndex={-1} />
      <nav className="mobile-menu-panel" id="mobile-navigation-panel" aria-label="Mobile navigation" aria-modal="true" role="dialog">
        <div className="mobile-menu-header">
          <div><p className="eyebrow">AVELIA BLOOM</p><h2>Find your kind of carry.</h2></div>
          <button ref={closeRef} type="button" className="mobile-menu-close" onClick={closeMenu} aria-label="Close navigation">×</button>
        </div>
        <HeaderSearchForm inputId="mobile-site-search" className="header-search-mobile" />
        <div className="mobile-menu-group">
          <span className="mobile-nav-label">Discover</span>
          <Link className="mobile-menu-primary" href="/shop" onClick={closeMenu}>Shop all <span aria-hidden="true">↗</span></Link>
          <Link href="/#collections" onClick={closeMenu}>Explore collections</Link>
        </div>
        <div className="mobile-menu-group">
          <span className="mobile-nav-label">Shop by mood</span>
          {collections.map((collection) => (
            <Link key={collection.slug} href={`/collections/${collection.slug}`} onClick={closeMenu}>
              <span>{collection.title}</span><small>{collection.menuDescription}</small>
            </Link>
          ))}
        </div>
        <div className="mobile-menu-group mobile-menu-information">
          <span className="mobile-nav-label">The brand & support</span>
          {informationNavigation.map((item) => (
            <Link key={item.href} href={item.href} onClick={closeMenu}>{item.label}</Link>
          ))}
          <Link href="/faqs" onClick={closeMenu}>FAQs</Link>
          <Link href="/shipping-returns" onClick={closeMenu}>Shipping &amp; returns</Link>
          <Link href="/contact" onClick={closeMenu}>Contact</Link>
        </div>
        <div className="mobile-menu-bag" onClick={closeMenu}><CartHeaderLink mobile /></div>
        <p className="mobile-menu-signoff">Carry love. Carry vibe.</p>
      </nav>
    </details>
  );
}
