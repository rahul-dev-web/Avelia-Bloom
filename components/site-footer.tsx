import Image from "next/image";
import Link from "next/link";

export function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="footer-main">
        <div className="footer-brand">
          <Link href="/" aria-label="Avelia Bloom home" className="footer-brand-home">
            <Image
              className="footer-wordmark-image"
              src="/avelia-bloom-wordmark.jpg"
              alt="Avelia Bloom"
              width={260}
              height={63}
            />
          </Link>
          <p>Carry love. Carry vibe.</p>
        </div>
        <div className="footer-links">
          <div>
            <p className="footer-heading">Explore</p>
            <Link href="/#collections">Collections</Link>
            <Link href="/about">Our story</Link>
            <Link href="/gifting">Gifting</Link>
            <Link href="/customise">Customise</Link>
          </div>
          <div>
            <p className="footer-heading">Need to know</p>
            <Link href="/faqs">FAQs</Link>
            <Link href="/shipping-returns">Shipping &amp; returns</Link>
            <Link href="/track">Track order</Link>
            <Link href="/support">Help &amp; support</Link>
            <Link href="/privacy">Privacy</Link>
            <Link href="/terms">Terms</Link>
          </div>
          <div>
            <p className="footer-heading">Say hello</p>
            <a href="mailto:aveliabloom.official@gmail.com">aveliabloom.official@gmail.com</a>
            <a href="https://www.instagram.com/avelia.in/" target="_blank" rel="noreferrer">Instagram</a>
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
