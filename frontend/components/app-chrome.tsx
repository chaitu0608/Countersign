"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { api } from "@/lib/api";
import type { Me } from "@/lib/types";

const BARE = ["/", "/login", "/signup"];

function UserMenu() {
  const [me, setMe] = useState<Me | null>(null);
  useEffect(() => { api.me().then(setMe).catch(() => undefined); }, []);
  if (!me) return null;
  return (
    <div className="flex items-center gap-3 border-l border-line pl-4 text-[12px]" data-testid="user-menu">
      <Link href="/team" className="text-muted hover:text-ink"><span className="text-ink">{me.name}</span> · {me.role.toLowerCase()} · {me.org.name}</Link>
      <button className="text-muted underline hover:text-ink" onClick={async () => { await api.logout().catch(() => undefined); window.location.href = "/login"; }}>Sign out</button>
    </div>
  );
}

/** The light app chrome (header, padded main, footer). The landing page at "/" draws its own. */
export function AppHeader() {
  const path = usePathname();
  if (path === "/") return null;
  const bare = BARE.includes(path);
  return (
          <header className="sticky top-0 z-30 border-b border-line bg-card/95 backdrop-blur">
            <div className="mx-auto flex h-11 max-w-[1320px] items-center justify-between px-5">
              <Link href="/" className="text-[13.5px] font-semibold tracking-tight">KhataSense <span className="font-normal text-muted">v2</span></Link>
              {bare ? null : <div className="flex items-center gap-4"><nav className="flex gap-4 text-[12.5px] text-muted">
                <Link href="/cases" className="hover:text-ink">Cases</Link>
                <Link href="/portfolio" className="hover:text-ink">Portfolio</Link>
                <Link href="/console" className="hover:text-ink">Console</Link>
                <Link href="/verify" className="hover:text-ink">Verifier</Link>
                <Link href="/models" className="hover:text-ink">Model card</Link>
                <Link href="/readiness" className="hover:text-ink">Readiness</Link>
                <Link href="/audit" className="hover:text-ink">Audit</Link>
                <Link href="/guide" className="hover:text-ink">Guide</Link>
              </nav><UserMenu /></div>}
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
