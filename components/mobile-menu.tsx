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

  useEffect(() => {
    function closeOnOutsidePointer(event: PointerEvent) {
      const menu = menuRef.current;
      if (menu?.open && event.target instanceof Node && !menu.contains(event.target)) {
        menu.open = false;
      }
    }

    function closeOnEscape(event: KeyboardEvent) {
      const menu = menuRef.current;
      if (event.key !== "Escape" || !menu?.open) return;
      menu.open = false;
      menu.querySelector("summary")?.focus();
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, []);

  function closeMenu() {
    if (menuRef.current) menuRef.current.open = false;
  }

  return (
    <details className="mobile-menu" ref={menuRef}>
      <summary aria-controls="mobile-navigation-panel">
        <span>Menu</span>
        <span className="menu-mark" aria-hidden="true">+</span>
      </summary>
      <nav className="mobile-menu-panel" id="mobile-navigation-panel" aria-label="Mobile navigation">
        <HeaderSearchForm inputId="mobile-site-search" className="header-search-mobile" />
        <Link href="/shop" onClick={closeMenu}>Shop all</Link>
        <span className="mobile-nav-label">Collections</span>
        {collections.map((collection) => (
          <Link key={collection.slug} href={`/collections/${collection.slug}`} onClick={closeMenu}>
            {collection.title}
          </Link>
        ))}
        {informationNavigation.map((item) => (
          <Link key={item.href} href={item.href} onClick={closeMenu}>{item.label}</Link>
        ))}
        <Link href="/faqs" onClick={closeMenu}>FAQs</Link>
        <Link href="/shipping-returns" onClick={closeMenu}>Shipping &amp; returns</Link>
        <Link href="/contact" onClick={closeMenu}>Contact</Link>
        <div onClick={closeMenu}><CartHeaderLink mobile /></div>
      </nav>
    </details>
  );
}
