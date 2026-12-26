import type { Metadata } from "next";
import { ContentPage } from "../../components/content-page";

export const metadata: Metadata = { title: "Privacy Policy", description: "How Avelia Bloom uses customer information." };

export default function PrivacyPage() {
  return (
    <ContentPage eyebrow="Your information" title="Privacy Policy" intro="This notice explains what information Avelia Bloom uses when you browse, place an order or contact us.">
      <section className="content-panel">
        <h2>Information we collect</h2>
        <p>When you place an order, we may collect your name, mobile number, email address (if supplied), delivery and billing address, PIN code, order details and delivery notes. A GSTIN is requested only when you choose a business invoice. We record your WhatsApp order-update preference when you opt in.</p>
        <h2>How we use it</h2>
        <p>We use this information to process and support orders, arrange delivery, verify payments, prepare eligible order documents, respond to enquiries, protect the store from misuse and meet applicable legal and accounting requirements.</p>
        <h2>Payments and service partners</h2>
        <p>Online payments are handled through Razorpay. Payment credentials are entered into the payment provider&apos;s checkout; Avelia Bloom uses the payment result and transaction references to manage your order. Delivery details are shared with the courier selected to fulfil your order. Service providers supporting the website, hosting, storage and communications may process information only as needed to provide their services.</p>
        <h2>Browser storage and messages</h2>
        <p>Your shopping bag may be saved in your browser so it remains available when you return. WhatsApp order updates are sent only when you opt in. You can ask us to stop those updates by replying STOP or contacting us.</p>
        <h2>Retention and your choices</h2>
        <p>We keep order, payment and invoice records for the time needed to operate the store and meet legal, tax, accounting and dispute-resolution obligations. You may contact us to request access to, correction of or deletion of personal information, subject to records we must retain by law.</p>
        <h2>Security and children</h2>
        <p>We use access controls and service-provider safeguards appropriate to an online store. No internet transmission or storage system can be guaranteed completely secure. The store is intended for adults making purchases; a parent or guardian should contact us if a child has supplied personal information.</p>
        <h2>Contact</h2>
        <p>For privacy questions or requests, email <a href="mailto:aveliabloom.official@gmail.com">aveliabloom.official@gmail.com</a>. Please do not send card numbers, passwords or payment credentials by email.</p>
        <p className="policy-effective">Effective date: 26 December 2026.</p>
      </section>
    </ContentPage>
  );
}
