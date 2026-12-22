import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductDetail } from "../../../components/product-detail";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { getActiveProductBySlug, getActiveProducts } from "../../../lib/catalogue";

type ProductPageProps = { params: Promise<{ slug: string }> };

export function generateStaticParams() {
  return getActiveProducts().map((product) => ({ slug: product.slug }));
}

export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = getActiveProductBySlug(slug);
  return product ? { title: product.name, description: product.description } : { title: "Product" };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const product = getActiveProductBySlug(slug);
  if (!product) notFound();

  return (
    <div className="site-shell">
      <SiteHeader />
      <main className="product-page"><ProductDetail product={product} /></main>
      <SiteFooter />
    </div>
  );
}
