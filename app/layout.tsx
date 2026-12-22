import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "AVELIA BLOOM — Carry love, Carry vibe",
    template: "%s | AVELIA BLOOM",
  },
  description:
    "Thoughtful everyday carry, made to bring a little more love and vibe to the everyday.",
  metadataBase: new URL(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
  ),
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en-IN">
      <body>{children}</body>
    </html>
  );
}
