import Link from "next/link";
import { SiteHeader } from "../components/site-header";
import { SiteFooter } from "../components/site-footer";
import {
  collectionHighlights,
  featuredPreviews,
  homepageContent,
} from "../lib/homepage-content";

export default function Home() {
  return (
    <div className="site-shell">
      <div className="announcement">{homepageContent.announcement}</div>
      <SiteHeader />

      <main>
        <section className="hero-section" aria-labelledby="hero-title">
          <div className="hero-inner page-width">
            <div className="hero-copy">
              <p className="eyebrow">{homepageContent.heroEyebrow}</p>
              <h1 id="hero-title">{homepageContent.heroTitle}</h1>
              <p className="hero-description">{homepageContent.heroBody}</p>
              <Link className="button button-dark" href="/shop">
                Explore the edits <span aria-hidden="true">↗</span>
              </Link>
              <p className="hero-caption">Avelia Bloom · Everyday, your way</p>
            </div>

            <figure className="hero-art">
              <div className="hero-art-wash" aria-hidden="true" />
              <div className="hero-art-label hero-art-label-top" aria-hidden="true">
                THE EVERYDAY EDIT
              </div>
              <div className="bag-illustration bag-illustration-large" aria-hidden="true">
                <span className="bag-handle" />
                <span className="bag-body">
                  <span className="bag-print">a little<br />more you</span>
                </span>
              </div>
              <figcaption>
                Concept illustration · Final product photography to be added
              </figcaption>
            </figure>
          </div>
          <div className="hero-bottom-line page-width">
            <span>Thoughtful everyday carry</span>
            <span>Designed around your vibe</span>
            <span>AVELIA BLOOM</span>
          </div>
        </section>

        <section className="intro-strip" aria-label="Brand introduction">
          <p>For the everyday plans.</p>
          <span aria-hidden="true">✳</span>
          <p>For the little detours.</p>
          <span aria-hidden="true">✳</span>
          <p>For everything that feels like you.</p>
        </section>

        <section className="section page-width" id="collections" aria-labelledby="collections-title">
          <div className="section-heading">
            <div>
              <p className="eyebrow">Find your kind of carry</p>
              <h2 id="collections-title">A vibe for every version of you.</h2>
            </div>
            <p className="section-aside">
              Four directions. One everyday essential. Browse each edit; product listings will appear as approved designs are added.
            </p>
          </div>

          <div className="collection-grid">
            {collectionHighlights.map((collection, index) => (
              <Link
                className={`collection-card collection-card-link collection-card-${collection.tone}`}
                href={`/collections/${collection.slug}`}
                key={collection.name}
              >
                <div className="collection-card-top">
                  <span>0{index + 1}</span>
                  <span>{collection.note}</span>
                </div>
                <div className="collection-art" aria-hidden="true">
                  <div className={`mini-bag mini-bag-${collection.tone}`}>
                    <span />
                    <b>{collection.tone === "custom" ? "YOUR<br />IDEA" : "AB"}</b>
                  </div>
                  <span className="collection-orbit" />
                </div>
                <div className="collection-card-copy">
                  <h3>{collection.name}</h3>
                  <p>{collection.description}</p>
                  <span className="text-link">Explore collection <span aria-hidden="true">↗</span></span>
                </div>
              </Link>
            ))}
          </div>
        </section>

        <section className="featured-section" id="featured-preview" aria-labelledby="featured-title">
          <div className="page-width">
            <div className="section-heading">
              <div>
                <p className="eyebrow">A first look</p>
                <h2 id="featured-title">A few ideas in the making.</h2>
              </div>
              <p className="section-aside">
                These are layout previews, not live products. Final designs,
                names, prices and availability will be added after approval.
              </p>
            </div>

            <div className="preview-grid">
              {featuredPreviews.map((item, index) => (
                <article className="preview-card" key={item.name}>
                  <div className={`preview-art preview-art-${item.tone}`}>
                    <div className={`mini-bag preview-bag mini-bag-${item.tone}`}>
                      <span />
                      <b>AB</b>
                    </div>
                    <span className="preview-index">0{index + 1}</span>
                  </div>
                  <div className="preview-card-meta">
                    <div>
                      <h3>{item.name}</h3>
                      <p>{item.descriptor}</p>
                    </div>
                    <span className="preview-status">Preview</span>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </section>

        <section className="story-section page-width" id="story" aria-labelledby="story-title">
          <div className="story-mark" aria-hidden="true">
            <span>AB</span>
            <i />
            <small>EST. IN THE MAKING</small>
          </div>
          <div className="story-copy">
            <p className="eyebrow">A little about us</p>
            <h2 id="story-title">{homepageContent.storyTitle}</h2>
            <p>{homepageContent.storyBody}</p>
            <Link className="text-link" href="/about">
              Get to know Avelia <span aria-hidden="true">↗</span>
            </Link>
          </div>
        </section>

        <section className="gifting-section">
          <div className="gifting-inner page-width">
            <div>
              <p className="eyebrow">A little something for someone</p>
              <h2>Good things are even better when shared.</h2>
              <p>
                We are shaping a gifting experience around thoughtful,
                everyday carry. Gift packaging and personal notes are not
                available or confirmed yet.
              </p>
              <Link className="button button-light" href="/gifting">
                Explore gifting <span aria-hidden="true">↗</span>
              </Link>
            </div>
            <div className="gift-art" aria-hidden="true">
              <span className="gift-ribbon gift-ribbon-one" />
              <span className="gift-ribbon gift-ribbon-two" />
              <span className="gift-note">A LITTLE<br />JOY</span>
            </div>
          </div>
        </section>

        <section className="closing-note page-width">
          <p className="eyebrow">Stay close</p>
          <h2>More to come. More to carry.</h2>
          <p>
            The storefront is being prepared. For questions in the meantime,
            reach us by email.
          </p>
          <a className="text-link" href="mailto:aveliabloom.official@gmail.com">
            Say hello <span aria-hidden="true">↗</span>
          </a>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
