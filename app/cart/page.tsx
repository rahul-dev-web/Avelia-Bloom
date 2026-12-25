import type { Metadata } from "next";
import { CartProvider } from "../../components/cart-provider";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
import { CartPage } from "../../components/cart-page";
import { getPublishedCatalogue } from "../../lib/catalogue-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Your Bag",
  description: "Review the items in your Avelia Bloom bag.",
};

export default async function CartRoute() {
  const products = await getPublishedCatalogue();
  return (
    <CartProvider products={products}>
      <div className="site-shell">
        <SiteHeader />
        <CartPage />
        <SiteFooter />
      </div>
    </CartProvider>
  );
}
