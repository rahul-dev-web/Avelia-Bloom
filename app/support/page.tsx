import type { Metadata } from "next";
import { SupportExperience } from "../../components/support-experience";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Help and support",
  description: "Avelia Bloom customer help and support information.",
};

export default function SupportPage() {
  const enabled =
    process.env.SUPPORT_AI_ENABLED === "true" &&
    Boolean(process.env.CLOUDFLARE_SUPPORT_AI_URL) &&
    Boolean(process.env.CLOUDFLARE_SUPPORT_AI_SECRET);
  return <SupportExperience enabled={enabled} />;
}
