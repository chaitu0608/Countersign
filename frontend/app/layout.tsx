import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "@fontsource/inter-tight/400.css";
import "@fontsource/inter-tight/500.css";
import "./globals.css";
import type { Metadata } from "next";
import { AppHeader, AppMain } from "@/components/app-chrome";
import Script from "next/script";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "KhataSense v2", description: "MSME cash-flow forensics and co-lending underwriting (synthetic data)" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <AppHeader />
        <AppMain>{children}</AppMain>
        {/* Swarm cursors effect: design by Joel Califa (califa.github.io/swarm-site), engine adapted via Swarm Rebuild. Credit kept in the script header. */}
        <Script src="/swarm-cursors.js" strategy="afterInteractive" data-label="Watch it build" data-position="bottom-right" />
      </body>
    </html>
  );
}
