import { ContentPage } from "../../components/content-page";

export default function GiftingPage() {
  return (
    <ContentPage
      eyebrow="Gifting"
      title="A little joy, ready to be shared."
      intro="We are planning a gifting experience for thoughtful, everyday carry."
    >
      <section className="content-panel">
        <p className="eyebrow">Coming together</p>
        <h2>Make the everyday feel a little more special.</h2>
        <p>
          Gift-ready packaging, gift notes and delivery options have not been
          finalised. We will publish the available choices here once they are
          confirmed.
        </p>
        <p>
          For a gifting enquiry in the meantime, email
          <a href="mailto:aveliabloom.official@gmail.com"> aveliabloom.official@gmail.com</a>.
        </p>
      </section>
    </ContentPage>
  );
}
