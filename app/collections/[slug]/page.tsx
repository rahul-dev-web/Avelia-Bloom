import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CatalogueProductCard } from "../../../components/catalogue-product-card";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { collectionDefinitions, getCollectionBySlug, getProductsForCollection } from "../../../lib/catalogue";

type CollectionPageProps = { params: Promise<{ slug: string }> };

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

  const products = getProductsForCollection(slug);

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
        <section className="catalogue-results page-width" aria-labelledby="collection-results-title">
          <div className="catalogue-results-heading">
            <h2 id="collection-results-title">{collection.kind === "customisation" ? "Make it yours" : "In this edit"}</h2>
            <span>{products.length} products</span>
          </div>
          {collection.kind === "customisation" ? (
            <div className="catalogue-empty-state">
              <p className="eyebrow">A personal touch</p>
              <h2>Customisation is being planned.</h2>
              <p>The available options, design approval process, custom pricing and timelines still need to be confirmed. Custom orders are not being accepted through this page yet.</p>
              <Link className="text-link" href="/contact">Contact Avelia <span aria-hidden="true">↗</span></Link>
            </div>
          ) : products.length > 0 ? (
            <div className="catalogue-product-grid">
              {products.map((product) => <CatalogueProductCard key={product.id} product={product} />)}
            </div>
          ) : (
            <div className="catalogue-empty-state">
              <p className="eyebrow">Coming into focus</p>
              <h2>No approved designs are published here yet.</h2>
              <p>This collection will show products only after their colour, design, photographs, price and availability are confirmed.</p>
              <Link className="text-link" href="/shop">Browse all collections <span aria-hidden="true">↗</span></Link>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
