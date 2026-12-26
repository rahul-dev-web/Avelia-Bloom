import { ContentPage } from "../../components/content-page";

export default function ShippingReturnsPage() {
  return (
    <ContentPage eyebrow="Delivery and aftercare" title="Shipping & Returns" intro="The delivery and support information below explains how an order is handled from checkout to your door.">
      <section className="content-panel">
        <h2>Delivery areas and charges</h2>
        <p>Delivery availability is checked against the PIN code you enter. Where a delivery rule is active, the applicable charge is shown in checkout before you pay. If a PIN is not serviceable or a delivery charge cannot be confirmed, checkout will not offer an unverified delivery promise.</p>
        <h2>Delivery estimates and tracking</h2>
        <p>An estimated delivery date is shown only when a reliable estimate is available for the destination. Dispatch and transit can be affected by carrier operations, weather, local restrictions and other events outside our control. After an order is placed, use its private order-status page for payment and shipment updates. Carrier tracking appears once a shipment has been created and the carrier provides updates.</p>
        <h2>Before you accept a delivery</h2>
        <p>Please check the parcel and product when it arrives. Keep the outer packaging and take clear photographs if the parcel or item appears damaged, defective or different from what you ordered.</p>
        <h2>Damaged, defective or incorrect items</h2>
        <p>Contact <a href="mailto:aveliabloom.official@gmail.com">aveliabloom.official@gmail.com</a> with your order number, a description of the issue and photographs where possible. Please contact us before returning anything. We will review the order and share the next steps and return instructions where a return is appropriate.</p>
        <h2>Returns, exchanges and refunds</h2>
        <p>Returns and exchanges are reviewed against the condition of the item, the reason for the request and applicable consumer law. Do not send a parcel to an address that has not been confirmed by our support team. Where a refund is approved, the method and processing details will be communicated with the decision. This process does not limit any consumer rights that apply under law.</p>
        <h2>Need help?</h2>
        <p>Email <a href="mailto:aveliabloom.official@gmail.com">aveliabloom.official@gmail.com</a> and include your order number. Keep your secure order-status link private.</p>
      </section>
    </ContentPage>
  );
}
