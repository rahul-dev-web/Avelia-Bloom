import type { Metadata } from "next";
import { CheckoutPage } from "../../components/checkout-page";
import { SiteFooter } from "../../components/site-footer";
import { SiteHeader } from "../../components/site-header";

export const metadata: Metadata = {
  title: "Guest Checkout",
  description: "Avelia Bloom guest checkout.",
};

export default function CheckoutRoute() {
  return (
    <div className="site-shell">
      <SiteHeader />
      <CheckoutPage />
      <SiteFooter />
    </div>
  );
}
