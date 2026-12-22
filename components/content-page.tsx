import type { ReactNode } from "react";
import { homepageContent } from "../lib/homepage-content";
import { SiteHeader } from "./site-header";
import { SiteFooter } from "./site-footer";

type ContentPageProps = {
  eyebrow: string;
  title: string;
  intro: string;
  children: ReactNode;
};

export function ContentPage({
  eyebrow,
  title,
  intro,
  children,
}: ContentPageProps) {
  return (
    <div className="site-shell">
      <div className="announcement">{homepageContent.announcement}</div>
      <SiteHeader />
      <main className="content-main">
        <header className="content-hero">
          <p className="eyebrow">{eyebrow}</p>
          <h1>{title}</h1>
          <p>{intro}</p>
        </header>
        <div className="content-body">{children}</div>
      </main>
      <SiteFooter />
    </div>
  );
}
