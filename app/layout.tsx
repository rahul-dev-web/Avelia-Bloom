import type { Metadata } from "next";
import "./globals.css";
import { CartProvider } from "../components/cart-provider";
import { getPublishedCatalogue } from "../lib/catalogue-server";

export const metadata: Metadata = {
  title: { default: "AVELIA BLOOM — Carry love, Carry vibe", template: "%s | AVELIA BLOOM" },
  description: "Thoughtful everyday carry, made to bring a little more love and vibe to the everyday.",
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000"),
  openGraph: {
    type: "website", locale: "en_IN", siteName: "AVELIA BLOOM",
    title: "AVELIA BLOOM — Carry love, Carry vibe",
    description: "Thoughtful everyday carry, made to bring a little more love and vibe to the everyday.",
  },
  twitter: {
    card: "summary", title: "AVELIA BLOOM — Carry love, Carry vibe",
    description: "Thoughtful everyday carry, made to bring a little more love and vibe to the everyday.",
  },
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const catalogue = await getPublishedCatalogue();
  return <html lang="en-IN"><body><CartProvider products={catalogue}>{children}</CartProvider></body></html>;
}
