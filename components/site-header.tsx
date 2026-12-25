import Image from "next/image";
import Link from "next/link";
import { collectionDefinitions } from "../lib/catalogue";
import { CartHeaderLink } from "./cart-header-link";
import { HeaderSearchForm } from "./header-search-form";
import { MobileMenu } from "./mobile-menu";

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
        <HeaderSearchForm inputId="desktop-site-search" />
        <CartHeaderLink />
      </nav>
      <MobileMenu collections={collectionDefinitions} informationNavigation={informationNavigation} />
    </header>
  );
}
