import { ContentPage } from "../../components/content-page";

const questions = [
  {
    question: "When will the collection be available?",
    answer:
      "The first collection is being prepared. Product designs and launch details will be published here when they are confirmed.",
  },
  {
    question: "What products will Avelia Bloom offer?",
    answer:
      "The initial direction is printed canvas tote bags. Final product names, designs and specifications are still being confirmed.",
  },
  {
    question: "Can I request a custom design?",
    answer:
      "Vibe It Your Way is the planned customisation direction. The available options, process and pricing are not final yet.",
  },
  {
    question: "Where can I find shipping and return details?",
    answer:
      "Shipping charges, dispatch timelines, returns and refund terms are still being finalised. We will publish the approved details before orders open.",
  },
];

export default function FAQsPage() {
  return (
    <ContentPage
      eyebrow="Need to know"
      title="A few things you might be wondering."
      intro="We will keep this page updated as the collection and customer experience are finalised."
    >
      <div className="faq-list">
        {questions.map((item) => (
          <details className="faq-item" key={item.question}>
            <summary>{item.question}<span aria-hidden="true">+</span></summary>
            <p>{item.answer}</p>
          </details>
        ))}
      </div>
    </ContentPage>
  );
}
