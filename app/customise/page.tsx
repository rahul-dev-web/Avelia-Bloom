import type { Metadata } from "next";
import { CustomisationExperience } from "../../components/customisation-experience";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Vibe It Your Way",
  description: "Share a custom tote-bag idea with Avelia Bloom.",
};

export default function CustomisePage() {
  const intakeEnabled =
    process.env.CUSTOMISATION_INTAKE_ENABLED === "true" &&
    Boolean(process.env.SUPABASE_SECRET_KEY) &&
    Boolean(process.env.CUSTOMISATION_RATE_LIMIT_SECRET) &&
    Boolean(process.env.CUSTOMISATION_PRIVACY_NOTICE_VERSION);
  return <CustomisationExperience intakeEnabled={intakeEnabled} />;
}
