import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogueBrowser } from "../../../components/catalogue-browser";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { collectionDefinitions, getCollectionBySlug } from "../../../lib/catalogue";
import { getPublishedCatalogue } from "../../../lib/catalogue-server";

type CollectionSearchParams = {
  q?: string | string[];
  colour?: string | string[];
  availability?: string | string[];
  sort?: string | string[];
};
type CollectionPageProps = {
  params: Promise<{ slug: string }>;
  searchParams: Promise<CollectionSearchParams>;
};
export const dynamicParams = true;

function firstParam(value: string | string[] | undefined) {
  return Array.isArray(value) ? value[0] : value;
}

export function generateStaticParams() {
  return collectionDefinitions.map((collection) => ({ slug: collection.slug }));
}
export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const collection = getCollectionBySlug(slug);
  return collection ? { title: collection.title, description: collection.description } : { title: "Collection" };
}
export const dynamic = "force-dynamic";

export default async function CollectionPage({ params, searchParams }: CollectionPageProps) {
  const [{ slug }, query] = await Promise.all([params, searchParams]);
  const collection = getCollectionBySlug(slug);
  if (!collection) notFound();

  if (collection.kind === "customisation") {
    return (
      <div className="site-shell">
        <SiteHeader />
        <main className="catalogue-page">
          <div className="catalogue-heading page-width">
            <nav className="breadcrumbs" aria-label="Breadcrumb">
              <Link href="/"><span>Home</span></Link><span aria-hidden="true">/</span>
              <Link href="/shop"><span>Shop all</span></Link><span aria-hidden="true">/</span>
              <span aria-current="page">{collection.title}</span>
            </nav>
            <p className="eyebrow">Shop by mood</p>
            <h1>{collection.title}</h1>
            <p>{collection.description}</p>
            <p className="catalogue-rule">{collection.menuDescription}</p>
            {collection.classificationNote ? <p className="catalogue-note">{collection.classificationNote}</p> : null}
          </div>
          <section className="catalogue-results page-width" aria-labelledby="collection-results-title">
            <div className="catalogue-results-heading"><h2 id="collection-results-title">Make it yours</h2><span>0 products</span></div>
            <div className="catalogue-empty-state">
              <p className="eyebrow">A personal touch</p><h2>Customisation is being planned.</h2>
              <p>The available options, design approval process, custom pricing and timelines still need confirmation. Custom orders are not being accepted yet.</p>
              <Link className="text-link" href="/contact">Contact Avelia <span aria-hidden="true">↗</span></Link>
            </div>
          </section>
        </main>
        <SiteFooter />
      </div>
    );
  }

  const allProducts = await getPublishedCatalogue();
  const products = allProducts.filter((product) => product.collectionSlugs.includes(slug));
  const initialFilters = {
    query: firstParam(query.q),
    colour: firstParam(query.colour),
    availability: firstParam(query.availability),
    sort: firstParam(query.sort),
  };

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="catalogue-page">
        <div className="catalogue-heading page-width">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/"><span>Home</span></Link><span aria-hidden="true">/</span>
            <Link href="/shop"><span>Shop all</span></Link><span aria-hidden="true">/</span>
            <span aria-current="page">{collection.title}</span>
          </nav>
          <p className="eyebrow">Shop by mood</p>
          <h1>{collection.title}</h1>
          <p>{collection.description}</p>
          <p className="catalogue-rule">{collection.menuDescription}</p>
          {collection.classificationNote ? <p className="catalogue-note">{collection.classificationNote}</p> : null}
        </div>
        <CatalogueBrowser products={products} collectionSlug={slug} initialFilters={initialFilters} />
      </main>
      <SiteFooter />
    </div>
  );
}
