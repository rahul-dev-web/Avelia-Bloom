import type { Metadata } from "next";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";
import { CartPage } from "../../components/cart-page";

export const metadata: Metadata = {
  title: "Your Bag",
  description: "Review the items in your Avelia Bloom bag.",
};

export default function CartRoute() {
  return (
    <div className="site-shell">
      <SiteHeader />
      <CartPage />
      <SiteFooter />
    </div>
  );
}
