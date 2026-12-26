import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { CartProvider } from "../../../components/cart-provider";
import { ProductDetail } from "../../../components/product-detail";
import { SiteFooter } from "../../../components/site-footer";
import { SiteHeader } from "../../../components/site-header";
import { getPublishedCatalogue } from "../../../lib/catalogue-server";

type ProductPageProps = { params: Promise<{ slug: string }> };
export const dynamicParams = true;
export async function generateMetadata({ params }: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = (await getPublishedCatalogue()).find((item) => item.slug === slug);
  return product ? { title: product.name, description: product.description } : { title: "Product" };
}
export const dynamic = "force-dynamic";

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const products = await getPublishedCatalogue();
  const product = products.find((item) => item.slug === slug);
  if (!product) notFound();
  return (
    <CartProvider products={products}>
      <div className="site-shell">
        <SiteHeader />
        <main className="product-page"><ProductDetail product={product} products={products} /></main>
        <SiteFooter />
      </div>
    </CartProvider>
  );
}
