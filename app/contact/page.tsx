import { ContentPage } from "../../components/content-page";

export default function ContactPage() {
  return (
    <ContentPage
      eyebrow="Say hello"
      title="We would love to hear from you."
      intro="For brand, product or collaboration enquiries, use the contact details below."
    >
      <section className="content-panel contact-panel">
        <div>
          <p className="eyebrow">Email</p>
          <a className="contact-value" href="mailto:aveliabloom.official@gmail.com">
            aveliabloom.official@gmail.com
          </a>
        </div>
        <div>
          <p className="eyebrow">Instagram</p>
          <a
            className="contact-value"
            href="https://www.instagram.com/avelia.in/"
            target="_blank"
            rel="noreferrer"
          >
            @avelia.in
          </a>
        </div>
      </section>
    </ContentPage>
  );
}
