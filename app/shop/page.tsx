import type { Metadata } from "next";
import Link from "next/link";
import { CatalogueBrowser } from "../../components/catalogue-browser";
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
        <CatalogueBrowser products={products} />
      </main>
      <SiteFooter />
    </div>
  );
}
