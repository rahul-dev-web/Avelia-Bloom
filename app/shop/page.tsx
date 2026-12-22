import type { Metadata } from "next";
import Link from "next/link";
import { CatalogueProductCard } from "../../components/catalogue-product-card";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
import { collectionDefinitions, getActiveProducts } from "../../lib/catalogue";

export const metadata: Metadata = {
  title: "Shop All",
  description: "Explore the Avelia Bloom tote collection.",
};

export default function ShopPage() {
  const products = getActiveProducts();

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="catalogue-page">
        <div className="catalogue-heading page-width">
          <p className="eyebrow">The Avelia edit</p>
          <h1>Shop all</h1>
          <p>Explore the collection by mood. Product listings will appear here as approved designs, prices and availability are added.</p>
          <nav className="catalogue-collection-links" aria-label="Shop collections">
            {collectionDefinitions.map((collection) => (
              <Link key={collection.slug} href={`/collections/${collection.slug}`}>{collection.title}</Link>
            ))}
          </nav>
        </div>
        <section className="catalogue-results page-width" aria-labelledby="shop-results-title">
          <div className="catalogue-results-heading">
            <h2 id="shop-results-title">All designs</h2>
            <span>{products.length} products</span>
          </div>
          {products.length > 0 ? (
            <div className="catalogue-product-grid">
              {products.map((product) => <CatalogueProductCard key={product.id} product={product} />)}
            </div>
          ) : (
            <div className="catalogue-empty-state">
              <p className="eyebrow">The catalogue is taking shape</p>
              <h2>Products are not published yet.</h2>
              <p>Final product names, photographs, prices and stock have not been approved. Nothing on this page is available to purchase yet.</p>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
