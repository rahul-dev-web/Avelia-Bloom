export default function Home() {
  return (
    <main className="site-shell">
      <div className="announcement">
        Made for the everyday. Carried your way.
      </div>

      <header className="site-header">
        <h1 className="wordmark">AVELIA BLOOM</h1>
      </header>

      <section className="hero" aria-labelledby="hero-title">
        <div className="hero-content">
          <p className="eyebrow">Carry love, Carry vibe</p>
          <h2 id="hero-title">A little more you, in every carry.</h2>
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
        <h3>Everyday carry, with a little more feeling.</h3>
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
