import "@fontsource/inter-tight/400.css";
import "@fontsource/inter-tight/500.css";
import "@fontsource/inter-tight/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import type { Metadata } from "next";
import type { ReactNode } from "react";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: "Countersign: the underwriting file a partner bank can verify",
  description: "Cash-flow underwriting for NBFCs co-lending MSME loans: GST and bank triangulation, circular-money detection, PDF forensics, and a signed Merkle passport the partner bank can verify.",
  openGraph: { title: "Countersign", description: "The underwriting file a partner bank can verify.", type: "website" },
};

/** Marketing site root layout: its own stylesheet (template design system), separate from the app's. */
export default function SiteLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      {/* Template stylesheet (compiled Tailwind v4) served as-is so the app's Tailwind v3 pipeline does not touch it */}
      {/* eslint-disable-next-line @next/next/no-css-tags */}
      <head><link rel="stylesheet" href="/site/site.css" /></head>
      <body className="min-h-full flex flex-col bg-background text-foreground">{children}</body>
    </html>
  );
}
