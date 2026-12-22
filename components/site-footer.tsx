import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <p className="footer-wordmark">AVELIA BLOOM</p>
          <p>Carry love. Carry vibe.</p>
        </div>
        <div className="footer-links">
          <div>
            <p className="footer-heading">Explore</p>
            <Link href="/#collections">Collections</Link>
            <Link href="/about">Our story</Link>
            <Link href="/gifting">Gifting</Link>
          </div>
          <div>
            <p className="footer-heading">Need to know</p>
            <Link href="/faqs">FAQs</Link>
            <Link href="/shipping-returns">Shipping &amp; returns</Link>
            <Link href="/contact">Contact</Link>
          </div>
          <div>
            <p className="footer-heading">Say hello</p>
            <a href="mailto:aveliabloom.official@gmail.com">
              aveliabloom.official@gmail.com
            </a>
            <a
              href="https://www.instagram.com/avelia.in/"
              target="_blank"
              rel="noreferrer"
            >
              Instagram
            </a>
          </div>
        </div>
      </div>
      <div className="footer-bottom">
        <span>© {new Date().getFullYear()} Avelia Bloom</span>
        <span>Made for the everyday.</span>
      </div>
    </footer>
  );
}
