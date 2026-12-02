"use client";
// Countersign marketing page (styles in public/site/site.css). Every number is read live from the
// synthetic demo workspace via /showcase; nothing here is a customer, a metric we have not measured, or a claim
// of compliance.
import { useEffect, useMemo, useRef, useState } from "react";
import { C as SERIES, StoryFigure } from "@/components/site/story-figure";
import { api } from "@/lib/api";
import type { Category, Showcase, ShowcaseFile } from "@/lib/types";
import { lakh } from "@/lib/utils";

type SceneMode = 0 | 1 | 2 | 3; // 0 read, 1 separate, 2 obligations, 3 seal
interface ScenePoint { ts: string; amt: number; cat: Category }
/** Auto-advance stops for reduced-motion users and while the visitor has paused motion. */
function motionPaused(): boolean {
  if (typeof window === "undefined") return false;
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches || document.documentElement.dataset.motion === "paused";
}
const PILOT_EMAIL = process.env.NEXT_PUBLIC_PILOT_EMAIL;
const grp = (n: number) => Math.round(n).toLocaleString("en-IN").replace(/,/g, " ");
const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const d = (ms: number) => ({ ["--delay" as string]: `${ms}ms` });
const CAT_LABEL: Record<Category, string> = {
  OPERATING_REVENUE: "Revenue", SUPPLIER_COGS: "Suppliers", PROPRIETOR_PERSONAL_DRAWING: "Owner drawings",
  INFORMAL_EMI_OBLIGATION: "Informal EMIs", STATUTORY_TAX_GST: "Tax", CIRCULAR_SELF_TRANSFER: "Circular",
};
const SCENES = [
  { key: "Read", eyebrow: "(01) For NBFCs / MSME co-lending / Every file", a: "The file your", b: "partner bank trusts.", body: "Countersign reads a small business's bank statement and GST returns, checks the PDF for edits, separates real revenue from dressed-up turnover, and seals the file so your co-lending bank can verify it instead of redoing it." },
  { key: "Separate", eyebrow: "(02) Separate / Money graph / Circular loops", a: "Real revenue,", b: "not round trips.", body: "Money sent out and brought back in a loop looks like turnover. Countersign finds the loops on the money graph and takes them out of revenue." },
  { key: "Obligations", eyebrow: "(03) Obligations / EMIs, drawings, tax", a: "What it owes", b: "every month.", body: "Informal EMIs paid over UPI, owner drawings and tax are pulled out of the narrations, so repayment capacity is measured on what is actually left." },
  { key: "Seal", eyebrow: "(04) Seal / Merkle passport / Ed25519", a: "Verified,", b: "not re-underwritten.", body: "Every transaction becomes a leaf in a signed Merkle tree. Change one rupee and the root no longer matches. The partner bank checks it without trusting us." },
] as const;
const STEPS = [
  ["Read", "Every entry,", "every source.", ["AA JSON, CSV or PDF statement,", "plus GSTR-1, 2B and 3B."]],
  ["Separate", "Revenue,", "not round trips.", ["Each transaction is classified and the money graph", "is searched for loops back to the business."]],
  ["Stress", "Capacity,", "under pressure.", ["Cash flow is forecast with an uncertainty band", "and stress-tested to a safe loan amount."]],
  ["Seal", "Signed once,", "checked anywhere.", ["Evidence goes into a signed Merkle tree; a maker", "recommends and a different checker confirms."]],
] as const;
const CAT_COLOR: Partial<Record<Category, string>> = { OPERATING_REVENUE: SERIES.revenue, CIRCULAR_SELF_TRANSFER: SERIES.circular, SUPPLIER_COGS: SERIES.suppliers, STATUTORY_TAX_GST: SERIES.tax, INFORMAL_EMI_OBLIGATION: SERIES.emi, PROPRIETOR_PERSONAL_DRAWING: SERIES.drawings };
const MON = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const WORDS = "A loan file should be checked the way an auditor checks books: every entry, against every other source, before money moves. Then sealed, so the next lender can check it again in a minute.".split(" ");

function Arrow({ className = "" }: { className?: string }) {
  return <svg width="14" height="14" viewBox="0 0 14 14" fill="none" className={className} aria-hidden="true"><path d="M1 7h12M8 2l5 5-5 5" stroke="currentColor" strokeWidth="1.2" /></svg>;
}

/** Template behaviour: [data-reveal] blocks animate in when they enter the viewport. */
function useReveal(dep: unknown) {
  useEffect(() => {
    const els = Array.from(document.querySelectorAll<HTMLElement>("[data-reveal]"));
    const fresh = els.filter((e) => !e.dataset.revealBound);
    fresh.forEach((e) => { e.dataset.revealBound = "1"; e.dataset.reveal = "pre"; });
    requestAnimationFrame(() => fresh.forEach((e) => { if (e.dataset.reveal === "pre") e.dataset.reveal = "out"; }));
    const io = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { (en.target as HTMLElement).dataset.reveal = "in"; io.unobserve(en.target); }
    }), { threshold: 0.01, rootMargin: "0px 0px -8% 0px" });
    els.filter((e) => e.dataset.reveal !== "in").forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [dep]);
}

function Fig({ n, title, sub, note }: { n: string; title: string; sub: string; note: string }) {
  return <div className="reveal-fade"><p className="hud text-ink">Fig. {n} / {title} / {sub}</p><p className="hud text-mute">{note}</p></div>;
}

function TextLink({ href, children, onClick }: { href?: string; children: string; onClick?: () => void }) {
  const inner = <><span className="relative pb-1">{children}<span className="absolute inset-x-0 bottom-0 h-px origin-left bg-ink/45 transition-colors duration-300 group-hover:bg-ink" aria-hidden="true" /></span><Arrow /></>;
  return onClick ? <button type="button" onClick={onClick} className="hud group inline-flex items-center gap-2 text-ink">{inner}</button> : <a className="hud group inline-flex items-center gap-2 text-ink" href={href}>{inner}</a>;
}

function PrimaryButton({ onClick, children, testId, disabled }: { onClick: () => void; children: string; testId?: string; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className="group inline-flex h-12 shrink-0 select-none items-stretch" data-testid={testId}>
      <span className="hud flex items-center bg-ink px-5 text-background transition-colors duration-300 ease-instrument group-hover:bg-[#FFFDF6]">{children}</span>
      <span className="flex w-12 items-center justify-center bg-signal text-background" aria-hidden="true"><Arrow /></span>
    </button>
  );
}

function IstClock() {
  const [t, setT] = useState("--:--:--");
  useEffect(() => {
    const f = () => setT(new Date().toLocaleTimeString("en-GB", { timeZone: "Asia/Kolkata", hour12: false }));
    f(); const id = setInterval(f, 1000); return () => clearInterval(id);
  }, []);
  return <time className="text-ink">{t}</time>;
}

export default function Landing() {
  const [sc, setSc] = useState<Showcase | null>(null);
  const [scene, setScene] = useState<SceneMode>(0);
  const [step, setStep] = useState<SceneMode>(0);
  const [paused, setPaused] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [lit, setLit] = useState(0);
  const [barOn, setBarOn] = useState(true);
  const manifestoRef = useRef<HTMLElement>(null);
  useEffect(() => { api.showcase().then(setSc).catch(() => setSc({ available: false })); }, []);
  useReveal(sc);

  const focus = sc?.available ? sc.focus ?? null : null;
  const files = useMemo(() => sc?.files ?? [], [sc]);
  const ff: ShowcaseFile | null = focus ? files.find((f) => f.key === focus.key) ?? null : null;
  const pts: ScenePoint[] = useMemo(() => (focus ? focus.points.map(([ts, amt, cat]) => ({ ts, amt, cat })) : []), [focus]);

  // Hero auto-advances like the template; pausable, and off under reduced motion
  useEffect(() => {
    if (paused) return;
    const id = setInterval(() => { if (!motionPaused()) setScene((s) => ((s + 1) % 4) as SceneMode); }, 8000);
    return () => clearInterval(id);
  }, [paused]);
  useEffect(() => { document.documentElement.dataset.motion = paused ? "paused" : "running"; }, [paused]);

  // Manifesto words light up with scroll; the platform's sticky scene follows the step in view
  useEffect(() => {
    const on = () => {
      const m = manifestoRef.current;
      if (m) { const r = m.getBoundingClientRect(); const prog = Math.min(1, Math.max(0, -r.top / Math.max(1, r.height - window.innerHeight))); setLit(Math.round(prog * WORDS.length * 1.15)); }
      let cur = 0;
      document.querySelectorAll<HTMLElement>("[data-step]").forEach((s, i) => { if (s.getBoundingClientRect().top < window.innerHeight * 0.55) cur = i; });
      setStep(cur as SceneMode);
      setBarOn(window.scrollY < window.innerHeight * 0.6);
    };
    on(); window.addEventListener("scroll", on, { passive: true }); return () => window.removeEventListener("scroll", on);
  }, []);

  const demo = async () => {
    setBusy(true); setErr(null);
    try { await api.demoLogin(); window.location.href = "/cases"; }
    catch { setErr("The live workspace is waking up (free hosting sleeps when idle). Try again in about a minute."); setBusy(false); }
  };

  // Evidence data, derived from the focus file's own transactions
  const ev = useMemo(() => {
    if (!pts.length) return null;
    const byMonth = new Map<string, { rev: number; circ: number }>();
    const heatMap = new Map<string, number[]>();
    const share = new Map<Category, number>();
    for (const p of pts) {
      const t = new Date(p.ts), k = `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}`;
      const m = byMonth.get(k) ?? { rev: 0, circ: 0 };
      if (p.cat === "OPERATING_REVENUE") m.rev += p.amt;
      if (p.cat === "CIRCULAR_SELF_TRANSFER") m.circ += p.amt;
      byMonth.set(k, m);
      const ist = new Date(t.getTime() + 5.5 * 3600_000);
      const hk = `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}`;
      if (!heatMap.has(hk)) heatMap.set(hk, new Array<number>(24).fill(0));
      heatMap.get(hk)![ist.getUTCHours()] += 1;
      share.set(p.cat, (share.get(p.cat) ?? 0) + p.amt);
    }
    const months = Array.from(byMonth.entries()).sort(([a], [b]) => a.localeCompare(b));
    const heatRows = Array.from(heatMap.entries()).sort(([a], [b]) => a.localeCompare(b));
    const heat = heatRows.map(([, r]) => r);
    const heatLabels = heatRows.map(([k]) => MON[Number(k.slice(5)) - 1]);
    const hmax = Math.max(1, ...heat.flat());
    let peak = { m: 0, h: 0, v: 0 };
    heat.forEach((row, m) => row.forEach((v, h) => { if (v > peak.v) peak = { m, h, v }; }));
    const total = Array.from(share.values()).reduce((a, b) => a + b, 0);
    const shares = Array.from(share.entries()).map(([c, v]) => ({ c, pct: (v / total) * 100 })).sort((a, b) => b.pct - a.pct);
    return { months, heat, heatLabels, hmax, peak, shares };
  }, [pts]);

  const S = SCENES[scene];
  const ranked = [...files].sort((a, b) => a.score - b.score);
  const circPct = ff ? Math.round((ff.circular_credits_inr / Math.max(1, ff.gross_credits_inr)) * 100) : 0;
  const stats: [string, string][] = ff && focus
    ? [["Transactions", grp(focus.points.length)], ["Circular share", `${circPct}%`], ["Period", `${ff.period[0]?.slice(0, 7) ?? ""} / ${ff.period[1]?.slice(0, 7) ?? ""}`]]
    : [["Transactions", "—"], ["Circular share", "—"], ["Period", "—"]];
  const stepLists: string[][] = [
    ["Statement + 3 GST returns", "PDF edit forensics", `Transactions in this file · ${focus ? grp(focus.points.length) : "—"}`],
    ["6 categories, calibrated", `Loops found here · ${ff?.loops ?? "—"}`, `Circular credits · ${ff ? lakh(ff.circular_credits_inr) : "—"}`],
    ["Quantile forecast + conformal band", "Monte Carlo stress test", `Adjusted DSCR here · ${ff ? ff.adjusted_dscr.toFixed(2) : "—"}`],
    ["Ed25519 + RFC 6962 Merkle tree", "Four-eyes, hash-chained audit", `Leaves in this passport · ${focus ? grp(focus.passport.leaf_count) : "—"}`],
  ];
  const nav: [string, string, string][] = [["Objectives", "#objectives", "02"], ["How it works", "#platform", "04"], ["Evidence", "#evidence", "05"], ["Pilot", "#pilot", "08"], ["Start here", "/start", "09"]];
  const prev = () => setScene((s) => ((s + 3) % 4) as SceneMode);
  const next = () => setScene((s) => ((s + 1) % 4) as SceneMode);

  return (
    <div className="h-full font-sans">
      <div className="relative flex min-h-svh flex-col">
        <a href="#main" className="hud sr-only z-[60] bg-ink px-4 py-3 text-background focus:not-sr-only focus:fixed focus:left-4 focus:top-4">Skip to content</a>

        <header className="site-header fixed inset-x-0 top-0 z-40 h-14 border-b border-hairline bg-background/90 transition-[transform,background-color] duration-500 ease-instrument desk:h-16">
          <div className="relative flex h-full items-center gap-3 px-gutter">
            <button type="button" aria-label="Open menu" aria-expanded={menu} aria-controls="site-menu" onClick={() => setMenu(true)} className="group -ml-2 flex size-10 items-center justify-center">
              <span className="flex w-5 flex-col gap-[5px]" aria-hidden="true"><span className="h-px w-full bg-ink" /><span className="h-px w-full bg-ink" /><span className="h-px w-3/5 bg-ink transition-[width] duration-500 ease-instrument group-hover:w-full" /></span>
            </button>
            <a aria-label="Countersign, home" className="font-heading text-[15px] font-semibold tracking-[0.2em] text-ink" href="/">COUNTERSIGN</a>
            <nav aria-label="Primary" className="absolute left-1/2 top-1/2 hidden -translate-x-1/2 -translate-y-1/2 lg:block">
              <ul className="flex items-center gap-6">
                {nav.map(([l, h, n]) => <li key={h}><a className="hud group inline-flex items-start gap-1 py-2 transition-colors duration-300 text-mute hover:text-ink" href={h}><span>{l}</span><sup className="relative -top-0.5 text-[9px] leading-none tracking-[0.08em] text-mute">{n}</sup></a></li>)}
              </ul>
            </nav>
            <div className="ml-auto flex items-center gap-4">
              <span className="hud flex items-center gap-2.5 text-ink"><span className="signal-dot" aria-hidden="true" /><span className="hidden xl:inline">{sc?.available ? "Demo ledger live" : "Connecting"}</span></span>
              <span className="hud hidden text-mute 2xl:inline"><span className="sr-only">India local time</span><span aria-hidden="true">IST </span><IstClock /></span>
              <button type="button" aria-pressed={paused} aria-label="Pause all motion" title="Pause all motion" onClick={() => setPaused((p) => !p)} className="flex size-9 items-center justify-center border transition-colors duration-300 border-ink/40 text-ink hover:border-ink">
                {paused ? <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M0 0l10 6-10 6z" fill="currentColor" /></svg> : <svg width="10" height="12" viewBox="0 0 10 12" aria-hidden="true"><path d="M1 0h2v12H1zM7 0h2v12H7z" fill="currentColor" /></svg>}
              </button>
              <a className="hud inline-flex h-9 items-center border px-4 transition-colors duration-300 border-ink/40 text-ink hover:border-ink" href="/login" data-testid="landing-open-app">Sign in</a>
            </div>
          </div>
        </header>

        <div id="site-menu" role="dialog" aria-modal="true" aria-label="Site menu" aria-hidden={!menu} className={`fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background transition-[opacity,visibility] duration-500 ease-instrument ${menu ? "visible opacity-100" : "invisible opacity-0"}`}>
          <div className="flex h-14 shrink-0 items-center justify-between border-b border-hairline px-gutter desk:h-16">
            <div className="flex items-center gap-6"><span className="font-heading text-[15px] font-semibold tracking-[0.2em] text-ink">COUNTERSIGN</span><span className="hud hidden text-mute sm:inline">Index / Navigation</span></div>
            <button type="button" onClick={() => setMenu(false)} className="hud group inline-flex h-9 items-center gap-3 border border-ink/40 pl-4 pr-3 text-ink transition-colors duration-300 hover:border-ink">Close<svg width="10" height="10" viewBox="0 0 10 10" aria-hidden="true"><path d="M1 1l8 8M9 1L1 9" stroke="currentColor" /></svg></button>
          </div>
          <div className="grid flex-1 gap-12 px-gutter py-8 desk:py-12">
            <nav aria-label="Site"><ul className="border-b border-hairline">
              {([["00", "Home", "#main"], ["01", "Start here: how to use it", "/start"], ["02", "How it works", "#platform"], ["03", "Evidence", "#evidence"], ["04", "Demo borrowers", "#selected-work"], ["05", "Verifier", "/verify"], ["06", "Model card", "/models"], ["07", "Sign in", "/login"], ["08", "Create a workspace", "/signup"]] as const).map(([n, l, h]) => (
                <li key={n} className="border-t border-hairline"><a onClick={() => setMenu(false)} className="group flex items-baseline gap-5 py-2.5 desk:py-3" href={h}><span className="hud w-8 shrink-0 text-mute">{n}</span><span className="font-heading text-[clamp(28px,3.6vw,48px)] font-medium leading-none tracking-[-0.03em] transition-colors duration-300 text-dim group-hover:text-ink">{l}</span></a></li>
              ))}
            </ul></nav>
          </div>
        </div>

        <main id="main" tabIndex={-1} className="flex-1 outline-none">
          {/* Fig. 01: the ledger as a point cloud */}
          <section aria-label="Demo ledger" className="hero-root relative desk:h-svh desk:min-h-[640px] desk:overflow-hidden">
            <div className="ks-fig" data-testid="ledger-cloud">
              <p className="hud text-ink" data-testid="landing-fig">Fig. 01 / {ff?.name ?? "Demo borrower"} / {S.key}</p>
              <p className="hud mb-6 text-mute">Synthetic borrower / {ff?.city ?? "India"} / six months of bank and GST data</p>
              {ff && focus ? <StoryFigure mode={scene} ff={ff} focus={focus} /> : <p className="hud text-mute">Loading the demo file…</p>}
            </div>

            <div className="flex items-stretch border-b border-hairline desk:hidden">
              <button type="button" aria-label="Previous scene" onClick={prev} className="flex size-12 flex-none items-center justify-center border-r border-hairline text-ink"><Arrow className="rotate-180" /></button>
              <div className="flex min-w-0 flex-1 flex-col justify-center gap-2 px-4">
                <p className="hud flex items-center gap-2 truncate text-ink" aria-live="polite"><span className="text-signal">{pad(scene + 1)}</span><span className="text-mute">/ 04</span><span className="truncate">{S.key}</span></p>
                <div className="flex gap-1.5">{SCENES.map((x, i) => <button key={x.key} type="button" aria-label={`Scene ${pad(i + 1)}, ${x.key}`} aria-current={i === scene} onClick={() => setScene(i as SceneMode)} className="flex h-4 flex-1 items-center"><span className={`block h-px w-full transition-colors duration-300 ${i === scene ? "bg-signal" : "bg-hairline"}`} /></button>)}</div>
              </div>
              <button type="button" aria-label="Next scene" onClick={next} className="flex size-12 flex-none items-center justify-center border-l border-hairline text-ink"><Arrow /></button>
            </div>

            <div className="relative z-10 px-gutter pb-10 pt-8 desk:pointer-events-none desk:absolute desk:bottom-[72px] desk:left-gutter desk:top-16 desk:flex desk:w-[40vw] desk:min-w-[380px] desk:flex-col desk:justify-center desk:p-0">
              <div key={scene} data-reveal="in" className="hero-copy max-w-full">
                <p className="hud reveal-fade text-signal" style={d(0)}>{S.eyebrow}</p>
                <h1 className="display-xl mt-5 text-[clamp(34px,9.6vw,56px)] desk:mt-7 desk:whitespace-nowrap desk:text-[clamp(40px,3.5vw,76px)]">
                  <span className="reveal-line"><span className="reveal-inner text-ink" style={d(120)}>{S.a}</span></span>
                  <span className="reveal-line"><span className="reveal-inner text-dim" style={d(210)}>{S.b}</span></span>
                </h1>
                <p className="reveal-fade body-copy mt-6 text-ink/85" style={d(380)}>{S.body}</p>
                <div className="reveal-fade mt-8 flex flex-wrap items-center gap-x-8 gap-y-5 desk:pointer-events-auto" style={d(480)}>
                  <PrimaryButton onClick={demo} disabled={busy || sc?.demo_login === false} testId="landing-demo">{busy ? "Opening…" : "Try the demo workspace"}</PrimaryButton>
                  <TextLink href="/start">How to use it</TextLink>
                </div>
                {err ? <p className="hud mt-4 text-signal" role="alert">{err}</p> : null}
              </div>
            </div>

            <div className="desk:hidden"><dl className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto border-y border-hairline">
              {stats.map(([k, v]) => <div key={k} className="flex min-w-[46vw] shrink-0 snap-start flex-col justify-center gap-1 border-r border-hairline px-4 py-4 first:pl-gutter last:border-r-0 last:pr-gutter sm:min-w-[32vw]"><dt className="hud text-mute">{k}</dt><dd className="hud whitespace-nowrap text-[14px] leading-5 tracking-[0.06em] text-ink"><span className="tabular-nums">{v}</span></dd></div>)}
            </dl></div>
            <div className="fixed inset-x-0 bottom-0 z-30 hidden h-[72px] border-t border-hairline bg-background/90 transition-transform duration-700 ease-instrument desk:block" style={{ transform: barOn ? "none" : "translateY(100%)" }}>
              <div className="mx-gutter flex h-full">
                <dl className="flex flex-none">
                  {stats.map(([k, v], i) => <div key={k} className={`flex flex-none flex-col justify-center gap-1 border-r border-hairline px-3 xl:min-w-[168px] xl:px-5 ${i === 0 ? "pl-0 xl:pl-0" : ""}`}><dt className="hud w-0 min-w-full text-mute xl:w-auto">{k}</dt><dd className="hud whitespace-nowrap text-[13px] leading-5 tracking-[0.06em] text-ink xl:text-[14px]"><span className="tabular-nums">{v}</span></dd></div>)}
                </dl>
                <nav aria-label="Scenes" className="grid min-w-0 flex-1 grid-cols-4">
                  {SCENES.map((x, i) => (
                    <button key={x.key} type="button" aria-current={i === scene} aria-label={`Scene ${pad(i + 1)}, ${x.key}`} onClick={() => setScene(i as SceneMode)} className={`hud group relative flex min-w-0 flex-col items-start justify-center gap-0.5 border-r border-hairline px-3 text-left transition-colors duration-300 xl:flex-row xl:items-center xl:gap-3 xl:px-5 ${i === scene ? "text-ink" : "text-mute hover:text-ink"}`}>
                      <span aria-hidden="true" className="absolute inset-x-0 -top-px h-px origin-left bg-signal transition-transform duration-500 ease-instrument" style={{ transform: `scaleX(${i === scene ? 1 : 0})` }} />
                      <span className={`transition-colors duration-300 ${i === scene ? "text-signal" : "text-mute group-hover:text-ink"}`} aria-hidden="true">{pad(i + 1)}</span>
                      <span className="max-w-full truncate tracking-[0.08em] xl:tracking-[0.14em]" aria-hidden="true">{x.key}</span>
                    </button>
                  ))}
                </nav>
                <div className="grid w-[168px] flex-none grid-cols-3">
                  <button type="button" aria-pressed={paused} aria-label="Pause scene" onClick={() => setPaused((p) => !p)} className="flex items-center justify-center border-r border-hairline text-ink transition-colors duration-300 hover:bg-panel">{paused ? <svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true"><path d="M0 0l8 5-8 5z" fill="currentColor" /></svg> : <svg width="8" height="10" viewBox="0 0 8 10" aria-hidden="true"><path d="M0 0h2v10H0zM6 0h2v10H6z" fill="currentColor" /></svg>}</button>
                  <button type="button" aria-label="Previous scene" onClick={prev} className="flex items-center justify-center border-r border-hairline text-ink transition-colors duration-300 hover:bg-panel"><Arrow className="rotate-180" /></button>
                  <button type="button" aria-label="Next scene" onClick={next} className="flex items-center justify-center text-ink transition-colors duration-300 hover:bg-panel"><Arrow /></button>
                </div>
              </div>
            </div>
            <p className="sr-only" aria-live="polite" aria-atomic="true">Scene {pad(scene + 1)} of 04, {S.key}. {S.a} {S.b}</p>
          </section>

          {/* Objectives for an NBFC business head: outcomes, how, and what a pilot measures. No claimed results. */}
          <section id="objectives" aria-labelledby="objectives-title" className="relative border-t border-hairline" data-testid="objectives">
            <div data-reveal="in" className="px-gutter pb-10 pt-20 desk:pt-24">
              <Fig n="02" title="Objectives" sub="For an NBFC co-lending MSME loans" note="Four outcomes / each one measured in a pilot" />
              <h2 id="objectives-title" className="display-lg mt-10 max-w-[22ch]"><span className="reveal-line"><span className="reveal-inner text-ink">Grow the MSME book</span></span><span className="reveal-line"><span className="reveal-inner text-dim" style={d(90)}>without growing the risk.</span></span></h2>
            </div>
            <ol className="border-t border-hairline" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(270px, 1fr))" }}>
              {([
                ["01", "Decide faster", "Turn a borrower's statement and GST returns into a decision-ready file in minutes instead of days of manual reading.", "Turnaround time per file, analyst hours per file"],
                ["02", "Stop dressed-up files", "Catch money sent in loops, loans repaid over UPI and edited PDFs before disbursal, not after the first missed EMI.", "Files flagged that your team confirms, fraud found before disbursal"],
                ["03", "Co-lend without re-checks", "Hand your partner bank a sealed file it can verify itself, so it stops re-underwriting what you already checked.", "Share of files the partner bank accepts without re-work, days to its decision"],
                ["04", "Every decision on record", "Every score explained factor by factor, two people on every decision, and a log that shows any later change.", "Audit queries answered from the record, time to answer them"],
              ] as const).map(([n, t, how, measure]) => (
                <li key={n} className="border-b border-r border-hairline px-gutter py-10">
                  <p className="hud text-signal">{n} / Objective</p>
                  <h3 className="mt-4 font-heading font-medium text-ink" style={{ fontSize: 26, lineHeight: 1.15, letterSpacing: "-0.02em" }}>{t}</h3>
                  <p className="mt-4 text-[15px] leading-[1.6] text-ink/85">{how}</p>
                  <p className="hud mt-6 text-mute">Measured in a pilot</p>
                  <p className="mt-1 text-[14px] leading-[1.5] text-ink">{measure}</p>
                </li>
              ))}
            </ol>
          </section>

          <section ref={manifestoRef} id="manifesto" aria-labelledby="manifesto-title" className="relative h-[230svh] border-t border-hairline">
            <div className="sticky top-0 flex h-svh flex-col px-gutter pb-16 pt-24 desk:pt-28">
              <div data-reveal="in"><Fig n="03" title="Position" sub="How we think" note={`Read slowly / ${WORDS.length} words`} /></div>
              <div className="relative mt-10 flex flex-1 items-center desk:mt-0">
                <div className="absolute bottom-[12%] left-0 top-[12%] w-px bg-hairline" aria-hidden="true"><span className="absolute inset-0 origin-top bg-signal" style={{ transform: `scaleY(${Math.min(1, lit / WORDS.length)})` }} /></div>
                <h2 id="manifesto-title" className="sr-only">Position</h2>
                <p className="pl-6 font-heading text-[clamp(30px,4.6vw,76px)] font-medium leading-[1.06] tracking-[-0.028em] desk:max-w-[24ch] desk:pl-10">
                  <span className="sr-only">{WORDS.join(" ")}</span>
                  <span aria-hidden="true">{WORDS.map((w, i) => <span key={i} className={`manifesto-word ${i < lit ? "is-lit" : ""}`}>{w}{i < WORDS.length - 1 ? " " : ""}</span>)}</span>
                </p>
              </div>
            </div>
          </section>

          <section id="platform" aria-labelledby="platform-title" className="relative border-t border-hairline">
            <div data-reveal="in" className="px-gutter pb-6 pt-20 desk:pb-0 desk:pt-24">
              <Fig n="04" title="Platform" sub="Statement to passport" note="Four instruments / one sealed file" />
              <h2 id="platform-title" className="display-md mt-8 max-w-[18ch]"><span className="reveal-line"><span className="reveal-inner text-ink" style={d(80)}>From the first statement</span></span><span className="reveal-line"><span className="reveal-inner text-dim" style={d(170)}>to the partner bank.</span></span></h2>
            </div>
            <div className="desk:grid desk:grid-cols-2">
              <div>
                <ol className="relative">
                  {STEPS.map(([k, a, b, body], i) => (
                    <li key={k} data-step={i} aria-current={step === i ? "step" : undefined} className="border-t border-hairline desk:flex desk:min-h-svh desk:items-center desk:border-t-0">
                      <div className="relative w-full border-b border-hairline bg-background desk:hidden">
                        {ff && focus ? <div className="p-4"><StoryFigure mode={i as SceneMode} ff={ff} focus={focus} /></div> : null}
                        <p className="hud pointer-events-none absolute left-gutter top-3 z-[2] text-mute" aria-hidden="true">{ff?.name ?? ""}</p>
                      </div>
                      <div data-reveal="in" className={`w-full px-gutter py-12 transition-opacity duration-700 ease-instrument desk:max-w-[620px] desk:py-24 ${step === i ? "" : "desk:opacity-35"}`}>
                        <p className="hud reveal-fade flex items-center gap-3 text-mute"><span className={`transition-colors duration-500 ${step === i ? "text-signal" : "text-mute"}`}>{pad(i + 1)}</span><span className="h-px w-8 bg-hairline" aria-hidden="true" /><span className="text-ink">{k}</span></p>
                        <h3 className="display-md mt-6"><span className="reveal-line"><span className="reveal-inner text-ink" style={d(80)}>{a}</span></span><span className="reveal-line"><span className="reveal-inner text-dim" style={d(170)}>{b}</span></span></h3>
                        <p className="reveal-fade mt-6 text-[15px] leading-[1.6] text-ink/85" style={d(260)}>{body.map((l) => <span key={l} className="block">{l}</span>)}</p>
                        <ul className="reveal-fade mt-8 max-w-[440px] border-t border-hairline" style={d(340)}>{stepLists[i].map((l) => <li key={l} className="hud border-b border-hairline py-3 text-ink">{l}</li>)}</ul>
                      </div>
                    </li>
                  ))}
                </ol>
                <div className="border-t border-hairline px-gutter pb-16 pt-8 desk:border-t-0 desk:pb-24 desk:pt-0"><TextLink href="/models">Read the model card</TextLink></div>
              </div>
              <div className="relative hidden border-l border-hairline desk:block">
                <div className="sticky top-0 h-svh">
                  <div className="ks-plat-fig bg-background">{ff && focus ? <StoryFigure mode={step} ff={ff} focus={focus} /> : null}</div>
                  <div className="pointer-events-none absolute inset-0 z-[2]" aria-hidden="true">
                    <p className="hud absolute left-6 top-20 text-ink">Fig. 04.{step + 1} / {STEPS[step][0]}</p>
                    <p className="hud absolute right-gutter top-20 text-right text-mute">{ff?.name ?? ""} / {ff?.city ?? ""}</p>
                    <div className="absolute bottom-8 left-6 right-gutter flex items-center gap-4">
                      {STEPS.map(([k], i) => <span key={k} className="flex flex-1 flex-col gap-2"><span className={`h-px w-full transition-colors duration-500 ${step === i ? "bg-signal" : "bg-hairline"}`} /><span className={`hud transition-colors duration-500 ${step === i ? "text-ink" : "text-mute"}`}>{pad(i + 1)} {k}</span></span>)}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section id="evidence" aria-labelledby="evidence-title" className="relative border-t border-hairline">
            <div data-reveal="in" className="grid gap-8 px-gutter pb-14 pt-20 desk:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] desk:pb-20 desk:pt-28">
              <div>
                <Fig n="05" title="Evidence" sub="One demo file" note={`${ff?.name ?? "Synthetic borrower"} / ${focus ? grp(focus.points.length) : "—"} transactions / synthetic data`} />
                <h2 id="evidence-title" className="display-lg mt-10"><span className="reveal-line"><span className="reveal-inner text-ink" style={d(80)}>What the statement</span></span><span className="reveal-line"><span className="reveal-inner text-dim" style={d(170)}>says back.</span></span></h2>
              </div>
              <p className="reveal-fade body-copy self-end text-ink/85 desk:justify-self-end" style={d(260)}>Every figure below is computed from one synthetic borrower&apos;s bank statement, the same file that is in the demo workspace. Nothing here is a real customer.</p>
            </div>
            {ev && ff ? (
              <div className="grid border-t border-hairline desk:grid-cols-2">
                <article data-reveal="in" className="flex min-w-0 flex-col border-b border-hairline px-gutter py-10 desk:px-12 desk:py-12 desk:border-r">
                  <ChartHead k="A" title="Revenue vs circular" sub="Credits per month, ₹ lakh: real revenue against money that came back in a loop" />
                  <div className="flex flex-1 flex-col justify-end">
                    <div className="mb-8 flex flex-wrap items-end gap-x-4 gap-y-1"><p className="font-heading text-[clamp(56px,7vw,104px)] font-medium leading-[0.9] tracking-[-0.04em] text-ink"><span className="tabular-nums">{circPct}%</span></p><p className="hud pb-2 text-ink">of credits<span className="block text-mute">were circular</span></p></div>
                    <AreaChart months={ev.months} />
                    <div className="hud mt-4 flex flex-wrap gap-x-5 gap-y-2 text-ink" style={{ letterSpacing: "0.08em" }}>
                      <span className="inline-flex items-center gap-2"><i className="inline-block" style={{ width: 10, height: 10, background: SERIES.revenue, borderRadius: 2 }} />Real revenue</span>
                      <span className="inline-flex items-center gap-2"><i className="inline-block" style={{ width: 10, height: 10, background: SERIES.circular, borderRadius: 2 }} />Circular money</span>
                    </div>
                  </div>
                </article>
                <article data-reveal="in" className="flex min-w-0 flex-col border-b border-hairline px-gutter py-10 desk:px-12 desk:py-12">
                  <ChartHead k="B" title="Rhythm" sub={`Transactions per hour (IST) / 24 h by ${ev.heat.length} months`} />
                  <div className="flex flex-1 flex-col justify-end"><div className="w-full">
                    <div className="mb-4 flex items-baseline justify-between gap-4"><p className="hud text-mute">Peak</p><p className="hud text-ink">{ev.heatLabels[ev.peak.m]} / {pad(ev.peak.h)}:00 / {ev.peak.v} txns</p></div>
                    <div role="img" aria-label="Heatmap of transaction counts by hour of day and month" className="grid select-none gap-px" style={{ gridTemplateColumns: "32px repeat(24, minmax(0, 1fr))" }}>
                      {ev.heat.map((row, m) => (
                        <div key={m} className="contents">
                          <span className="flex items-center font-mono text-[10px] uppercase tracking-[0.08em] text-mute" aria-hidden="true">{ev.heatLabels[m]}</span>
                          {row.map((v, h) => <span key={h} aria-hidden="true" className="reveal-cell relative h-5 sm:h-6" style={{ backgroundColor: v ? `rgba(236, 230, 216, ${(0.06 + (v / ev.hmax) * 0.6).toFixed(3)})` : "rgba(236, 230, 216, 0.035)", ["--delay" as string]: `${(m + h) * 22}ms` }} />)}
                        </div>
                      ))}
                    </div>
                  </div></div>
                </article>
                <article data-reveal="in" className="flex min-w-0 flex-col border-b border-hairline px-gutter py-10 desk:px-12 desk:py-12 desk:border-r">
                  <ChartHead k="C" title="Credit score" sub={`${files.length} synthetic borrowers, ranked, weakest first`} />
                  <ol className="border-t border-hairline">
                    {ranked.map((f, i) => (
                      <li key={f.key} className="grid grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-4 border-b border-hairline py-3">
                        <span className="hud text-mute">{pad(i + 1)}</span>
                        <span className="min-w-0"><span className="hud block truncate text-ink">{f.name}</span><span className="mt-2 block h-px bg-hairline"><span className="block h-px bg-signal" style={{ width: `${Math.max(4, Math.min(100, ((f.score - 300) / 600) * 100))}%` }} /></span></span>
                        <span className="hud tabular-nums text-ink">{f.score} <span className="text-mute">{f.band.replace("_", " ")}</span></span>
                      </li>
                    ))}
                  </ol>
                </article>
                <article data-reveal="in" className="flex min-w-0 flex-col border-b border-hairline px-gutter py-10 desk:px-12 desk:py-12">
                  <ChartHead k="D" title="Where the money went" sub="Share of rupee value by category, this file" />
                  <Treemap shares={ev.shares} />
                </article>
              </div>
            ) : null}
          </section>

          <section id="selected-work" aria-labelledby="selected-work-title" className="relative border-t border-hairline">
            <div data-reveal="in" className="flex flex-wrap items-end justify-between gap-8 px-gutter pb-12 pt-20 desk:pb-16 desk:pt-28">
              <div>
                <Fig n="06" title="Demo borrowers" sub="Synthetic" note="Four files, four stories" />
                <h2 id="selected-work-title" className="display-lg mt-10"><span className="reveal-line"><span className="reveal-inner text-ink">Four borrowers,</span></span><span className="reveal-line"><span className="reveal-inner text-dim" style={d(90)}>four ways a file can mislead.</span></span></h2>
              </div>
              <div className="reveal-fade"><TextLink onClick={demo}>Open them in the demo</TextLink></div>
            </div>
            <ul className="group/list border-t border-hairline">
              {files.map((f, i) => (
                <li key={f.key} className="group/row relative border-b border-hairline transition-opacity duration-500 ease-instrument">
                  <span className="absolute inset-y-0 left-0 w-[3px] origin-top bg-signal transition-transform duration-500 ease-instrument scale-y-0" aria-hidden="true" />
                  <button type="button" onClick={demo} className="grid w-full min-w-0 grid-cols-[2.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-2 py-7 pl-gutter pr-4 text-left desk:grid-cols-[4rem_minmax(0,1.5fr)_minmax(0,1fr)_minmax(0,1fr)_auto] desk:gap-x-8 desk:py-9 desk:pr-gutter">
                    <span className="hud self-start pt-2 text-mute desk:self-center desk:pt-0">{pad(i + 1)}</span>
                    <span className="min-w-0"><span className="block truncate font-heading font-medium leading-none tracking-[-0.03em] text-ink transition-transform duration-500 ease-instrument desk:group-hover/row:translate-x-2" style={{ fontSize: "clamp(26px, 2.9vw, 46px)" }}>{f.name}</span><span className="hud mt-3 flex gap-3 text-mute desk:hidden"><span>{f.city}</span><span>Score {f.score}</span></span></span>
                    <span className="hud hidden gap-3 text-mute desk:flex"><span className="text-ink">{f.city}</span><span>Score {f.score}</span></span>
                    <span className="hud hidden text-mute desk:block">{f.loops ? `${f.loops} circular loops` : f.nach_bounces ? `${f.nach_bounces} NACH bounces` : f.integrity < 90 ? `PDF integrity ${f.integrity.toFixed(0)}` : "Clean file"}</span>
                    <Arrow className="hidden text-ink desk:block" />
                  </button>
                </li>
              ))}
            </ul>
          </section>

          <section id="status" aria-labelledby="status-title" className="relative border-t border-hairline">
            <div data-reveal="in" className="grid gap-8 px-gutter pb-20 pt-20 desk:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] desk:pb-28 desk:pt-28">
              <div>
                <Fig n="07" title="Status" sub="Where we are" note="Measured on synthetic data so far" />
                <h2 id="status-title" className="display-lg mt-10"><span className="reveal-line"><span className="reveal-inner text-ink">A working product,</span></span><span className="reveal-line"><span className="reveal-inner text-dim" style={d(90)}>not yet a validated one.</span></span></h2>
              </div>
              <ul className="reveal-fade self-end border-t border-hairline">
                {sc?.metrics?.macro_f1 != null ? <li className="hud border-b border-hairline py-3 text-ink">Classifier macro F1 · {sc.metrics.macro_f1.toFixed(3)} <span className="text-mute">/ held-out synthetic</span></li> : null}
                {sc?.metrics?.circular_recall != null ? <li className="hud border-b border-hairline py-3 text-ink">Circular-transfer recall · {sc.metrics.circular_recall.toFixed(3)} <span className="text-mute">/ held-out synthetic</span></li> : null}
                <li className="hud border-b border-hairline py-3 text-ink">Real borrower files · <span className="text-mute">not yet measured</span></li>
                <li className="hud border-b border-hairline py-3 text-ink">Certification · <span className="text-mute">none claimed</span></li>
                <li className="hud border-b border-hairline py-3 text-ink">RBI co-lending directions · <span className="text-mute">in force 1 Jan 2026</span></li>
              </ul>
            </div>
          </section>

          <section id="pilot" aria-labelledby="pilot-title" className="relative border-t border-hairline" data-testid="pilot">
            <div data-reveal="in" className="grid gap-8 px-gutter pb-20 pt-20 desk:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] desk:pb-28 desk:pt-28">
              <div>
                <Fig n="08" title="Pilot" sub="Four weeks" note="Your files, your outcomes, measured against your own process" />
                <h2 id="pilot-title" className="display-lg mt-10"><span className="reveal-line"><span className="reveal-inner text-ink">Prove it on</span></span><span className="reveal-line"><span className="reveal-inner text-dim" style={d(90)}>your own files.</span></span></h2>
                <p className="reveal-fade body-copy mt-6 text-ink/85">Success criteria are set by your credit team before the pilot starts, so the result answers your question, not ours.</p>
              </div>
              <ol className="reveal-fade self-end border-t border-hairline">
                {([
                  ["Week 1", "Agree the success criteria and a sample of past MSME files, with borrower consent."],
                  ["Week 2", "Run the sample through Countersign next to your normal process; nothing changes in production."],
                  ["Week 3", "Your credit team reviews every flag and decision; your partner bank tries verifying the sealed files."],
                  ["Week 4", "Read out the measured results against the criteria agreed in week 1, and decide."],
                ] as const).map(([w, t]) => (
                  <li key={w} className="grid border-b border-hairline py-4" style={{ gridTemplateColumns: "96px minmax(0,1fr)", gap: "16px" }}>
                    <span className="hud text-signal">{w}</span><span className="text-[15px] leading-[1.55] text-ink">{t}</span>
                  </li>
                ))}
              </ol>
            </div>
          </section>

          <section id="engage" aria-labelledby="closing-title" className="relative overflow-hidden border-t border-hairline">
            <div data-reveal="in" className="px-gutter pb-20 pt-20 desk:pb-28 desk:pt-28">
              <Fig n="09" title="Engage" sub="Start a pilot" note="For NBFCs co-lending MSME loans" />
              <h2 id="closing-title" className="mt-14 font-heading text-[clamp(52px,11.4vw,210px)] font-medium leading-[0.9] tracking-[-0.045em] desk:mt-20"><span className="reveal-line"><span className="reveal-inner text-ink" style={d(80)}>Verify,</span></span><span className="reveal-line"><span className="reveal-inner text-dim" style={d(180)}>don&apos;t trust.</span></span></h2>
              <div className="reveal-fade mt-12 flex flex-wrap items-center gap-x-8 gap-y-5">
                <PrimaryButton onClick={demo}>Try the demo workspace</PrimaryButton>
                {PILOT_EMAIL ? <TextLink href={`mailto:${PILOT_EMAIL}?subject=Countersign%20pilot`}>Talk to us about a pilot</TextLink> : null}
                <TextLink href="/signup">Create a lender workspace</TextLink>
              </div>
            </div>
          </section>
        </main>

        <footer className="relative border-t border-hairline pb-20 pt-6 desk:pb-24 desk:pt-10">
          <div className="flex flex-wrap items-baseline justify-between gap-6 px-gutter">
            <p className="hud text-ink">Countersign / Sheet 09 of 09</p>
            <p className="hud text-mute">Prototype / synthetic demo data / underwriting support, not a credit decision</p>
            <p className="hud text-mute">Built by chaitu0608</p>
          </div>
        </footer>
      </div>
    </div>
  );
}

function ChartHead({ k, title, sub }: { k: string; title: string; sub: string }) {
  return <header className="mb-8 flex items-start justify-between gap-6"><div><p className="hud text-ink">{k} / {title}</p><p className="hud text-mute">{sub}</p></div><span className="draw-x mt-2 hidden h-px w-16 bg-hairline sm:block" aria-hidden="true" /></header>;
}

function AreaChart({ months }: { months: [string, { rev: number; circ: number }][] }) {
  const W = 560, H = 220, L = 40, R = 520, T = 14, Bt = 192;
  const max = Math.max(1, ...months.map(([, v]) => Math.max(v.rev, v.circ))) / 1e5;
  const mag = Math.pow(10, Math.floor(Math.log10(max)));
  const stepV = mag * (max / mag > 5 ? 2 : max / mag > 2 ? 1 : 0.5);
  const top = Math.ceil(max / stepV) * stepV;
  const x = (i: number) => L + (i * (R - L)) / Math.max(1, months.length - 1);
  const y = (v: number) => Bt - (v / 1e5 / top) * (Bt - T);
  const line = (k: "rev" | "circ") => months.map(([, v], i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(v[k]).toFixed(1)}`).join("");
  const ticks = Array.from({ length: Math.round(top / stepV) + 1 }, (_, i) => +(i * stepV).toFixed(2));
  const every = Math.max(1, Math.ceil(months.length / 6));
  return (
    <svg viewBox={`0 0 ${W} ${H}`} width="100%" className="block overflow-visible" role="img" aria-label="Monthly operating revenue and circular credits, in lakh rupees">
      {ticks.map((t) => { const yy = Bt - (t / top) * (Bt - T); return <g key={t}><line x1={L} x2={R} y1={yy} y2={yy} stroke={t ? "#26231F" : "#3A362F"} strokeWidth="1" shapeRendering="crispEdges" /><text x={L - 10} y={yy} dy="0.32em" textAnchor="end" fill="#8A8478" className="font-mono text-[10px] tracking-[0.08em]">{t}</text></g>; })}
      {months.map(([k], i) => (i % every === 0 ? <text key={k} x={x(i)} y="212" textAnchor="middle" fill="#8A8478" className="font-mono text-[10px] tracking-[0.1em]">{k.slice(2).replace("-", ".")}</text> : null))}
      <path d={`${line("rev")}L${x(months.length - 1)},${Bt}L${L},${Bt}Z`} fill="rgba(0, 168, 136, 0.10)" className="reveal-cell" style={d(700)} />
      <path d={line("rev")} fill="none" stroke={SERIES.revenue} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="draw-path" />
      <path d={line("circ")} fill="none" stroke={SERIES.circular} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" pathLength={1} className="draw-path" />
    </svg>
  );
}

function Treemap({ shares }: { shares: { c: Category; pct: number }[] }) {
  // slice-and-dice layout, largest first, alternating columns and rows (same shape as the template's materials chart)
  const cells: { c: Category; pct: number; l: number; t: number; w: number; h: number }[] = [];
  let l = 0, t = 0, w = 100, h = 100, rest = 100;
  shares.forEach((s, i) => {
    const f = s.pct / Math.max(0.0001, rest);
    if (i === shares.length - 1) cells.push({ ...s, l, t, w, h });
    else if (i % 2 === 0) { const cw = w * f; cells.push({ ...s, l, t, w: cw, h }); l += cw; w -= cw; }
    else { const ch = h * f; cells.push({ ...s, l, t, w, h: ch }); t += ch; h -= ch; }
    rest -= s.pct;
  });
  return (
    <div className="flex flex-1 flex-col justify-end"><div className="relative w-full overflow-hidden" style={{ aspectRatio: "1.6" }} role="img" aria-label={shares.map((s) => `${CAT_LABEL[s.c]} ${s.pct.toFixed(0)}%`).join(", ")}>
      {cells.map((x, i) => (
        <div key={x.c} className="treemap-cell absolute" style={{ left: `${x.l}%`, top: `${x.t}%`, width: `${x.w}%`, height: `${x.h}%` }}>
          <div className="absolute inset-0 border border-background" style={{ backgroundColor: CAT_COLOR[x.c] ?? "#4A463F", opacity: 0.85 }} />
          <div className="relative flex h-full flex-col justify-between overflow-hidden p-2.5"><span className="hud truncate text-ink">{CAT_LABEL[x.c]}</span><span className="font-heading text-[clamp(16px,1.8vw,26px)] font-medium leading-none tracking-[-0.02em] text-ink"><span className="tabular-nums">{x.pct.toFixed(0)}%</span></span></div>
        </div>
      ))}
    </div></div>
  );
}
