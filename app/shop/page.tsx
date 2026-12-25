import type { Metadata } from "next";
import Link from "next/link";
import { CatalogueBrowser } from "../../components/catalogue-browser";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
import { collectionDefinitions } from "../../lib/catalogue";
import { getPublishedCatalogue } from "../../lib/catalogue-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = { title: "Shop All", description: "Explore the Avelia Bloom tote collection." };

type ShopSearchParams = {
  q?: string | string[];
  collection?: string | string[];
  colour?: string | string[];
  availability?: string | string[];
  sort?: string | string[];
};

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export default async function ShopPage({
  searchParams,
}: {
  searchParams: Promise<ShopSearchParams>;
}) {
  const [products, params] = await Promise.all([getPublishedCatalogue(), searchParams]);
  const initialFilters = {
    query: firstParam(params.q),
    collection: firstParam(params.collection),
    colour: firstParam(params.colour),
    availability: firstParam(params.availability),
    sort: firstParam(params.sort),
  };

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="catalogue-page">
        <div className="catalogue-heading page-width">
          <p className="eyebrow">The Avelia edit</p>
          <h1>Shop all</h1>
          <p>Explore the collection by mood. Only published products and approved variants appear here.</p>
          <nav className="catalogue-collection-links" aria-label="Shop collections">
            {collectionDefinitions.map((collection) => <Link key={collection.slug} href={`/collections/${collection.slug}`}>{collection.title}</Link>)}
          </nav>
        </div>
        <CatalogueBrowser products={products} initialFilters={initialFilters} />
      </main>
      <SiteFooter />
    </div>
  );
}
