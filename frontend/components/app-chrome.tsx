"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** The light app chrome (header, padded main, footer). The landing page at "/" draws its own. */
export function AppHeader() {
  if (usePathname() === "/") return null;
  return (
          <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
            <div className="mx-auto flex h-11 max-w-[1320px] items-center justify-between px-5">
              <Link href="/" className="text-[13.5px] font-semibold tracking-tight">KhataSense <span className="font-normal text-muted">v2</span></Link>
              <nav className="flex gap-4 text-[12.5px] text-muted">
                <Link href="/cases" className="hover:text-ink">Cases</Link>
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
  );
}

export function AppMain({ children }: { children: ReactNode }) {
  if (usePathname() === "/") return <>{children}</>;
  return (
    <>
      <main className="mx-auto max-w-[1320px] px-5 py-5">{children}</main>
      <footer className="mx-auto max-w-[1320px] px-5 pb-6 text-[11px] text-muted">Synthetic data. Prototype underwriting output, not a credit decision.</footer>
    </>
  );
}
