import "@fontsource/inter/400.css";
import "@fontsource/inter/500.css";
import "@fontsource/inter/600.css";
import "@fontsource/jetbrains-mono/400.css";
import "@fontsource/jetbrains-mono/500.css";
import "./globals.css";
import type { Metadata } from "next";
import Link from "next/link";
import Script from "next/script";
import type { ReactNode } from "react";

export const metadata: Metadata = { title: "KhataSense v2", description: "MSME cash-flow forensics and co-lending underwriting (synthetic data)" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
          <div className="mx-auto flex h-11 max-w-[1320px] items-center justify-between px-5">
            <Link href="/" className="text-[13.5px] font-semibold tracking-tight">KhataSense <span className="font-normal text-muted">v2</span></Link>
            <nav className="flex gap-4 text-[12.5px] text-muted">
              <Link href="/" className="hover:text-ink">Cases</Link>
              <Link href="/portfolio" className="hover:text-ink">Portfolio</Link>
              <Link href="/console" className="hover:text-ink">Console</Link>
              <Link href="/verify" className="hover:text-ink">Verifier</Link>
              <Link href="/models" className="hover:text-ink">Model card</Link>
              <Link href="/readiness" className="hover:text-ink">Readiness</Link>
              <Link href="/audit" className="hover:text-ink">Audit</Link>
              <Link href="/guide" className="hover:text-ink">Guide</Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto max-w-[1320px] px-5 py-5">{children}</main>
        {/* Swarm cursors effect: design by Joel Califa (califa.github.io/swarm-site), engine adapted via Swarm Rebuild. Credit kept in the script header. */}
        <Script src="/swarm-cursors.js" strategy="afterInteractive" data-label="Watch it build" data-position="bottom-right" />
        <footer className="mx-auto max-w-[1320px] px-5 pb-6 text-[11px] text-muted">Synthetic data. Prototype underwriting output, not a credit decision.</footer>
      </body>
    </html>
  );
}
