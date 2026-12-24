import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogueBrowser } from "../../../components/catalogue-browser";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { collectionDefinitions, getCollectionBySlug } from "../../../lib/catalogue";
import { getPublishedCatalogue } from "../../../lib/catalogue-server";

type CollectionPageProps = { params: Promise<{ slug: string }> };
export const dynamicParams = true;

export function generateStaticParams() {
  return collectionDefinitions.map((collection) => ({ slug: collection.slug }));
}
export async function generateMetadata({ params }: CollectionPageProps): Promise<Metadata> {
  const { slug } = await params;
  const collection = getCollectionBySlug(slug);
  return collection ? { title: collection.title, description: collection.description } : { title: "Collection" };
}
export default async function CollectionPage({ params }: CollectionPageProps) {
  const { slug } = await params;
  const collection = getCollectionBySlug(slug);
  if (!collection) notFound();
  const allProducts = await getPublishedCatalogue();
  const products = allProducts.filter((product) => product.collectionSlugs.includes(slug));
  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="catalogue-page">
        <div className="catalogue-heading page-width">
          <nav className="breadcrumbs" aria-label="Breadcrumb">
            <Link href="/">Home</Link><span aria-hidden="true">/</span>
            <Link href="/shop">Shop all</Link><span aria-hidden="true">/</span>
            <span aria-current="page">{collection.title}</span>
          </nav>
          <p className="eyebrow">Shop by mood</p>
          <h1>{collection.title}</h1>
          <p>{collection.description}</p>
          <p className="catalogue-rule">{collection.menuDescription}</p>
          {collection.classificationNote ? <p className="catalogue-note">{collection.classificationNote}</p> : null}
        </div>
        {collection.kind === "customisation" ? (
          <section className="catalogue-results page-width" aria-labelledby="collection-results-title">
            <div className="catalogue-results-heading"><h2 id="collection-results-title">Make it yours</h2><span>0 products</span></div>
            <div className="catalogue-empty-state">
              <p className="eyebrow">A personal touch</p><h2>Customisation is being planned.</h2>
              <p>The available options, design approval process, custom pricing and timelines still need confirmation. Custom orders are not being accepted yet.</p>
              <Link className="text-link" href="/contact">Contact Avelia <span aria-hidden="true">↗</span></Link>
            </div>
          </section>
        ) : <CatalogueBrowser products={products} collectionSlug={slug} />}
      </main>
      <SiteFooter />
    </div>
  );
}
