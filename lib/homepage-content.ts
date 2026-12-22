// Public-facing copy for the Phase 2 homepage.
// Keep this in one place until an admin content/settings workflow exists.
export const homepageContent = {
  announcement: "A little more joy in the everyday.",
  heroEyebrow: "Carry love. Carry vibe.",
  heroTitle: "A little more you, in every carry.",
  heroBody:
    "Everyday totes with room for your plans, your finds, and everything that feels like you.",
  storyTitle: "Made for the things you carry — and the moments around them.",
  storyBody:
    "Avelia Bloom is an independent tote-bag label taking shape around thoughtful design, expressive prints, and the small details that make an everyday essential feel personal.",
};

export const collectionHighlights = [
  {
    name: "Black Vibes",
    slug: "black-vibes",
    description: "A darker mood, made to go with your everyday.",
    tone: "black",
    note: "The black edit",
  },
  {
    name: "Double Take",
    slug: "double-take",
    description: "Two-tone directions with a little contrast.",
    tone: "contrast",
    note: "The two-tone edit",
  },
  {
    name: "Beige Mood",
    slug: "beige-mood",
    description: "Soft neutrals for a quieter kind of statement.",
    tone: "beige",
    note: "The neutral edit",
  },
  {
    name: "Vibe It Your Way",
    slug: "vibe-it-your-way",
    description: "A space for ideas that feel personal.",
    tone: "custom",
    note: "Your idea, your vibe",
  },
] as const;

// These are visual placeholders only, not real products or sellable SKUs.
export const featuredPreviews = [
  { name: "Design direction 01", descriptor: "Black concept", tone: "black" },
  { name: "Design direction 02", descriptor: "Neutral concept", tone: "beige" },
] as const;
