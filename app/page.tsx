import Image from "next/image";

export default function Home() {
  return (
    <main className="site-shell">
      <div className="announcement">
        Made for the everyday. Carried your way.
      </div>

      <header className="site-header">
        <Image
          className="brand-logo"
          src="/avelia-bloom-logo.webp"
          alt="Avelia Bloom — Carry love, Carry vibe"
          width={300}
          height={70}
          priority
        />
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-content">
          <p className="eyebrow">Carry love, Carry vibe</p>
          <h1 id="hero-title">A little more you, in every carry.</h1>
          <p className="hero-copy">
            Thoughtful canvas carry for the everyday — expressive, easy, and
            made to move with your mood.
          </p>
          <a className="hero-link" href="#our-approach">
            Discover Avelia
          </a>
        </div>
      </section>

      <section className="brand-note" id="our-approach">
        <h2>Everyday carry, with a little more feeling.</h2>
        <p>
          This is the starting point for Avelia Bloom. The storefront,
          collections, product details, and shopping experience will be built
          in the next development phases using approved brand and product
          content.
        </p>
      </section>

      <footer className="site-footer">
        AVELIA BLOOM · Carry love, Carry vibe
      </footer>
    </main>
  );
}
