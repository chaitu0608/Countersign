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
    <div className="hud flex items-center gap-4 border-l border-line pl-4" data-testid="user-menu">
      <Link href="/team" title={me.org.name} className="whitespace-nowrap text-muted hover:text-ink"><span className="text-ink">{me.name}</span> / {me.role.toLowerCase()}</Link>
      {me.org.kind === "demo_sandbox" ? (
        <button className="inline-flex h-9 items-center border border-signal/60 px-3 text-signal transition-colors hover:border-signal" data-testid="demo-switch"
          title="The demo has one maker and one checker. Switch to play the other role."
          onClick={async () => { await api.demoLogin(me.role === "CHECKER" ? "MAKER" : "CHECKER"); window.location.reload(); }}>
          Act as {me.role === "CHECKER" ? "maker" : "checker"}
        </button>
      ) : null}
      <button className="inline-flex h-9 items-center border border-ink/40 px-4 text-ink transition-colors hover:border-ink" onClick={async () => { await api.logout().catch(() => undefined); window.location.href = "/login"; }}>Sign out</button>
    </div>
  );
}

const NAV: [string, string][] = [["Start here", "/start"], ["Cases", "/cases"], ["Portfolio", "/portfolio"], ["Console", "/console"], ["Verifier", "/verify"], ["Model", "/models"], ["Readiness", "/readiness"], ["Audit", "/audit"], ["Guide", "/guide"]];

/** App chrome in the site's instrument style (header, padded main, footer). */
export function AppHeader() {
  const path = usePathname();
  const bare = BARE.includes(path);
  return (
    <header className="sticky top-0 z-30 h-14 border-b border-line bg-canvas/90 backdrop-blur">
      <div className="mx-auto flex h-full max-w-[1440px] items-center gap-6 px-6">
        <a href="/" className="text-[14px] font-semibold tracking-[0.2em]">COUNTERSIGN</a>
        {bare ? null : (
          <>
            <nav aria-label="App" className="hud flex flex-1 items-center gap-5 overflow-x-auto">
              {NAV.map(([l, h], i) => {
                const on = path === h || (h !== "/" && path.startsWith(h + "/")) || (h === "/cases" && path.startsWith("/cases"));
                return <Link key={h} href={h} className={`inline-flex items-start gap-1 whitespace-nowrap py-2 transition-colors ${on ? "text-ink" : "text-muted hover:text-ink"}`}><span>{l}</span><sup className={`relative -top-0.5 text-[9px] leading-none tracking-[0.08em] ${on ? "text-signal" : "text-dim"}`}>{String(i + 1).padStart(2, "0")}</sup></Link>;
              })}
            </nav>
            <UserMenu />
          </>
        )}
      </div>
    </header>
  );
}

export function AppMain({ children }: { children: ReactNode }) {
  return (
    <>
      <main className="mx-auto max-w-[1440px] px-6 py-6">{children}</main>
      <footer className="hud mx-auto flex max-w-[1440px] justify-between border-t border-line px-6 py-5 text-muted"><span>Countersign / prototype</span><span>Synthetic data / underwriting support, not a credit decision</span></footer>
    </>
  );
}
