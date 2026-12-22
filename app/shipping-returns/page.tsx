import { ContentPage } from "../../components/content-page";

export default function ShippingReturnsPage() {
  return (
    <ContentPage
      eyebrow="The practical details"
      title="Shipping & returns"
      intro="Clear delivery and after-sales information will be published before checkout is enabled."
    >
      <section className="content-panel">
        <p className="eyebrow">Details in progress</p>
        <h2>We will make the terms clear before you order.</h2>
        <p>
          Shipping charges, serviceable locations, dispatch timelines,
          estimated delivery, cancellations, returns, exchanges and refunds
          have not yet been approved. No delivery or return promise is being
          made on this preview page.
        </p>
        <p>
          Please check back before placing an order. For a question, contact
          <a href="mailto:aveliabloom.official@gmail.com"> aveliabloom.official@gmail.com</a>.
        </p>
      </section>
    </ContentPage>
  );
}
