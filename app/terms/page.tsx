import type { Metadata } from "next";
import { ContentPage } from "../../components/content-page";

export const metadata: Metadata = { title: "Terms of Purchase", description: "Terms for browsing and ordering from Avelia Bloom." };

export default function TermsPage() {
  return (
    <ContentPage eyebrow="The essentials" title="Terms of Purchase" intro="These terms apply when you use the Avelia Bloom website and place an order.">
      <section className="content-panel">
        <h2>Products and availability</h2>
        <p>Product descriptions, photographs, options and prices are provided to help you choose. Colours may look different across screens. An item is available to order only when it is listed as available at checkout. We may correct a genuine listing or pricing error before accepting an order.</p>
        <h2>Orders and payment</h2>
        <p>Submitting checkout details creates an order request. Payment is completed through the payment option presented on the secure order page. An order is treated as paid only after the payment provider confirms the transaction. Do not pay to a personal account or through instructions sent outside the official checkout.</p>
        <h2>Price, delivery charges and taxes</h2>
        <p>The final payable amount, including applicable taxes and delivery charges, will be shown before payment. Delivery availability and charges depend on the delivery PIN and the store&apos;s active service rules. Do not rely on an estimate or price shown elsewhere on the site when it differs from the checkout total.</p>
        <h2>Delivery and order changes</h2>
        <p>Delivery timing can depend on the destination, carrier operations and events outside our control. Where tracking is available, use the private order-status link provided after checkout. Contact us promptly if your address or order details need correction; changes may not be possible once fulfilment has started.</p>
        <h2>Returns, refunds and consumer rights</h2>
        <p>Our process for damaged, defective or incorrect items is described on the Shipping &amp; Returns page. Contact us before sending an item back so the request and return instructions can be reviewed. Nothing in these terms is intended to remove rights that cannot be excluded under applicable consumer law.</p>
        <h2>Website use and intellectual property</h2>
        <p>Do not misuse the website, attempt unauthorised access, interfere with its operation or copy Avelia Bloom branding, product photography or original content for commercial use without permission.</p>
        <h2>Contact</h2>
        <p>For order or terms questions, email <a href="mailto:aveliabloom.official@gmail.com">aveliabloom.official@gmail.com</a>.</p>
        <p className="policy-effective">Effective date: 26 December 2026.</p>
      </section>
    </ContentPage>
  );
}
