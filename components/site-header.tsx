import Image from "next/image";
import Link from "next/link";

const navigation = [
  { label: "Shop", href: "/#collections" },
  { label: "Our story", href: "/about" },
  { label: "Gifting", href: "/gifting" },
  { label: "FAQs", href: "/faqs" },
  { label: "Contact", href: "/contact" },
];

export function SiteHeader() {
  return (
    <header className="site-header">
      <Link className="brand-home" href="/" aria-label="Avelia Bloom home">
        <Image
          className="brand-logo"
          src="/avelia-bloom-logo.webp"
          alt="Avelia Bloom — Carry love, Carry vibe"
          width={300}
          height={70}
          priority
        />
      </Link>

      <nav className="desktop-nav" aria-label="Main navigation">
        {navigation.map((item) => (
          <Link key={item.href} href={item.href}>
            {item.label}
          </Link>
        ))}
      </nav>

      <details className="mobile-menu">
        <summary aria-label="Open navigation menu">
          <span>Menu</span>
          <span className="menu-mark" aria-hidden="true">+</span>
        </summary>
        <nav className="mobile-menu-panel" aria-label="Mobile navigation">
          {navigation.map((item) => (
            <Link key={item.href} href={item.href}>
              {item.label}
            </Link>
          ))}
          <Link href="/shipping-returns">Shipping &amp; returns</Link>
        </nav>
      </details>
    </header>
  );
}
