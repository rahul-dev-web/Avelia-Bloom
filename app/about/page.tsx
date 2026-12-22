import { ContentPage } from "../../components/content-page";

export default function AboutPage() {
  return (
    <ContentPage
      eyebrow="Our story"
      title="Carry love. Carry vibe."
      intro="Avelia Bloom is taking shape around thoughtful canvas carry and everyday self-expression."
    >
      <section className="content-panel">
        <p className="eyebrow">The idea</p>
        <h2>Everyday essentials can still feel personal.</h2>
        <p>
          Avelia Bloom is an independent tote-bag label in the making. The
          direction is simple: bring together expressive design, useful
          everyday carry, and a warm visual language that feels like Avelia.
        </p>
        <p>
          Our first collection is being prepared. Final product stories,
          materials and care details will be published once each design is
          confirmed.
        </p>
      </section>
    </ContentPage>
  );
}
