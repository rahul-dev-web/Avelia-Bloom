import Image from "next/image";
import Link from "next/link";
import { collectionDefinitions } from "../lib/catalogue";
import { CartHeaderLink } from "./cart-header-link";

const informationNavigation = [
  { label: "Our story", href: "/about" },
  { label: "Gifting", href: "/gifting" },
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="brand-home" href="/" aria-label="Avelia Bloom home">
        <Image
          className="brand-logo"
          src="/avelia-bloom-wordmark.jpg"
          alt="Avelia Bloom — Carry love, Carry vibe"
          width={320}
          height={77}
          priority
          sizes="(max-width: 760px) 58vw, 250px"
        />
      </Link>
      <nav className="desktop-nav" aria-label="Main navigation">
        <Link href="/shop">Shop all</Link>
        <details className="desktop-collections">
          <summary>Collections <span aria-hidden="true">⌄</span></summary>
          <div className="desktop-collections-panel">
            <div>
              <p className="mega-menu-eyebrow">Find your kind of carry</p>
              <h2>Shop by mood.</h2>
              <p>Four directions. One everyday essential.</p>
            </div>
            <div className="mega-menu-links">
              {collectionDefinitions.map((collection) => (
                <Link key={collection.slug} href={`/collections/${collection.slug}`}>
                  <span>{collection.title}</span>
                  <small>{collection.menuDescription}</small>
                </Link>
              ))}
            </div>
          </div>
        </details>
        {informationNavigation.map((item) => <Link key={item.href} href={item.href}>{item.label}</Link>)}
        <CartHeaderLink />
      </nav>
      <details className="mobile-menu">
        <summary aria-label="Open navigation menu"><span>Menu</span><span className="menu-mark" aria-hidden="true">+</span></summary>
        <nav className="mobile-menu-panel" aria-label="Mobile navigation">
          <Link href="/shop">Shop all</Link>
          <span className="mobile-nav-label">Collections</span>
          {collectionDefinitions.map((collection) => <Link key={collection.slug} href={`/collections/${collection.slug}`}>{collection.title}</Link>)}
          <Link href="/about">Our story</Link>
          <Link href="/gifting">Gifting</Link>
          <Link href="/faqs">FAQs</Link>
          <Link href="/shipping-returns">Shipping &amp; returns</Link>
          <Link href="/contact">Contact</Link>
          <CartHeaderLink mobile />
        </nav>
      </details>
    </header>
  );
}
