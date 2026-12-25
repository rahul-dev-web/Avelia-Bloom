import type { Metadata } from "next";
import { CartProvider } from "../../components/cart-provider";
import { CheckoutPage } from "../../components/checkout-page";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
import { getPublishedCatalogue } from "../../lib/catalogue-server";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Guest Checkout",
  description: "Avelia Bloom guest checkout.",
};

export default async function CheckoutRoute() {
  const products = await getPublishedCatalogue();
  return (
    <CartProvider products={products}>
      <div className="site-shell">
        <SiteHeader />
        <CheckoutPage />
        <SiteFooter />
      </div>
    </CartProvider>
  );
}
