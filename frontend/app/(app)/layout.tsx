import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/inter-tight/400.css";
import "@fontsource/inter-tight/500.css";
import "@fontsource/inter-tight/600.css";
import "../globals.css";
import type { Metadata } from "next";
import { AppHeader, AppMain } from "@/components/app-chrome";
import type { ReactNode } from "react";

const SITE = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
export const metadata: Metadata = {
  metadataBase: new URL(SITE),
  title: { default: "Countersign: the underwriting file a partner bank can verify", template: "%s · Countersign" },
  description: "Cash-flow underwriting for NBFCs co-lending MSME loans: GST and bank triangulation, circular-money detection, PDF forensics, and a signed Merkle passport the partner bank can verify.",
  openGraph: { title: "Countersign", description: "The underwriting file a partner bank can verify.", type: "website" },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppHeader />
        <AppMain>{children}</AppMain>
      </body>
    </html>
  );
}
