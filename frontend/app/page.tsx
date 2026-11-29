"use client";
// Marketing page. Every number on it is read live from the synthetic demo workspace via /showcase.
// Positioning and copy rules: .agents/product-marketing.md and docs/STRATEGY.md. No invented customers or metrics.
import Link from "next/link";
import Script from "next/script";
import { useEffect, useState } from "react";
import { LedgerCloud, type CloudPoint } from "@/components/ledger-cloud";
import { api } from "@/lib/api";
import type { Category, Showcase } from "@/lib/types";
import { lakh } from "@/lib/utils";

const LANES: Category[] = ["OPERATING_REVENUE", "SUPPLIER_COGS", "PROPRIETOR_PERSONAL_DRAWING", "INFORMAL_EMI_OBLIGATION", "STATUTORY_TAX_GST", "CIRCULAR_SELF_TRANSFER"];
const PILOT_EMAIL = process.env.NEXT_PUBLIC_PILOT_EMAIL;
const eyebrow = "font-mono text-[11px] uppercase tracking-[0.14em] text-[#8A8478]";
const pct = (a: number, b: number) => `${Math.round((a / Math.max(b, 1)) * 100)}%`;

export default function Landing() {
  const [sc, setSc] = useState<Showcase | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.showcase().then(setSc).catch(() => setSc({ available: false })); }, []);

  const focus = sc?.available ? sc.focus ?? null : null;
  const t0 = focus ? new Date(focus.points[0]?.[0] ?? 0).getTime() : 0;
  const points: CloudPoint[] = focus ? focus.points.map(([ts, amt, cat]) => ({ day: (new Date(ts).getTime() - t0) / 86_400_000, logAmount: Math.log10(Math.max(1, amt)), lane: Math.max(0, LANES.indexOf(cat)), accent: cat === "CIRCULAR_SELF_TRANSFER" })) : [];
  const ff = focus ? sc?.files?.find((f) => f.key === focus.key) ?? null : null;
  const m = sc?.metrics ?? null;
  const demoOff = sc?.demo_login === false;

  const demo = async () => {
    setBusy(true); setErr(null);
    try { await api.demoLogin(); window.location.href = "/cases"; }
    catch { setErr("The demo workspace is not available on this server right now."); setBusy(false); }
  };
  const primary = "bg-[#ECE6D8] px-5 py-3 text-[14px] font-medium text-[#0A0908] hover:bg-white disabled:opacity-50";
  const secondary = "border border-[#3A362F] px-5 py-3 text-[14px] hover:border-[#ECE6D8]";

  return (
    <div className="min-h-screen bg-[#0A0908] text-[#ECE6D8]" style={{ fontFamily: '"Inter Tight", Inter, system-ui, sans-serif' }}>
      <header className="fixed inset-x-0 top-0 z-40 h-14 border-b border-[#26231F] bg-[#0A0908]/90 backdrop-blur">
        <div className="flex h-full items-center justify-between px-6 lg:px-12">
          <Link href="/" className="text-[15px] font-medium tracking-[0.12em]">KhataSense</Link>
          <nav className="hidden gap-7 text-[13px] text-[#8A8478] md:flex">
            <a href="#how" className="hover:text-[#ECE6D8]">How it works</a>
            <a href="#verify" className="hover:text-[#ECE6D8]">Verification</a>
            <a href="#status" className="hover:text-[#ECE6D8]">Status</a>
            <Link href="/verify" className="hover:text-[#ECE6D8]">Verifier</Link>
          </nav>
          <Link href="/login" className="border border-[#3A362F] px-4 py-2 text-[13px] hover:border-[#ECE6D8]" data-testid="landing-open-app">Sign in</Link>
        </div>
      </header>

      {/* Hero: the one bold element is a real ledger, with the circular money in blue. */}
      <section className="relative min-h-[100svh] overflow-hidden pt-14">
        <div className="absolute inset-y-0 right-0 w-full pt-14 lg:w-[68%]" aria-hidden>{points.length ? <LedgerCloud points={points} lanes={LANES.length} /> : null}</div>
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-r from-[#0A0908] via-[#0A0908]/60 to-transparent lg:via-[#0A0908]/0" />
        <div className="pointer-events-none relative z-10 flex min-h-[calc(100svh-3.5rem)] max-w-[720px] flex-col justify-center px-6 lg:px-12">
          <p className={eyebrow}>For NBFCs co-lending MSME loans with banks</p>
          <h1 className="mt-5 text-[40px] font-medium leading-[1.05] tracking-tight sm:text-[56px]">The underwriting file a partner bank can verify.</h1>
          <p className="mt-6 max-w-[560px] text-[17px] leading-relaxed text-[#B8B1A3]">
            KhataSense reads a small business&apos;s bank statement and GST returns, separates real revenue from money sent in circles and hidden loans,
            checks the PDF for edits, and seals the whole file so your co-lending partner can check it to the rupee instead of redoing it.
          </p>
          <div className="pointer-events-auto mt-9 flex flex-wrap items-center gap-3">
            <button onClick={demo} disabled={busy || demoOff} className={primary} data-testid="landing-demo">{busy ? "Opening…" : "Try the demo workspace"}</button>
            {PILOT_EMAIL ? <a href={`mailto:${PILOT_EMAIL}?subject=KhataSense%20pilot`} className={secondary}>Talk to us about a pilot</a> : <Link href="/signup" className={secondary}>Create a lender workspace</Link>}
          </div>
          {err ? <p className="mt-3 text-[13px] text-[#E8A0A0]" role="alert">{err}</p> : null}
          <p className="mt-4 text-[12.5px] text-[#8A8478]">The demo uses four synthetic borrowers. No real customer data.</p>
          {ff ? <p className="mt-10 text-[12.5px] text-[#8A8478]"><span className="mr-2 inline-block h-2 w-2 bg-[#86B6F0]" />Behind this text: every transaction of {ff.name}, a synthetic {ff.city} trader. Blue is circular money.</p> : null}
        </div>
      </section>

      {/* Problem, told with the demo file's own numbers. */}
      {ff ? (
        <section className="border-t border-[#26231F] px-6 py-24 lg:px-12">
          <p className={eyebrow}>The problem</p>
          <h2 className="mt-4 max-w-[760px] text-[32px] font-medium leading-tight">Turnover can be dressed up. This file shows {lakh(ff.gross_credits_inr)} of credits.</h2>
          <div className="mt-12 grid gap-px bg-[#26231F] sm:grid-cols-3">
            {[
              [pct(ff.circular_credits_inr, ff.gross_credits_inr), "of those credits are the business's own money coming back in a loop", `${ff.loops} loops found on the money graph`],
              [ff.itc_mismatch_pct != null ? `${Math.round(ff.itc_mismatch_pct)}%` : "–", "gap between tax credit claimed and what suppliers filed", "GST returns checked against the bank statement"],
              [String(ff.score), `credit score, band ${ff.band.replace("_", " ").toLowerCase()}`, "every point traced to a named factor"],
            ].map(([n, l, s]) => (
              <div key={l} className="bg-[#0A0908] p-7">
                <div className="num text-[44px] font-medium">{n}</div>
                <div className="mt-2 text-[15px]">{l}</div>
                <div className="mt-1 text-[13px] text-[#8A8478]">{s}</div>
              </div>
            ))}
          </div>
          {ff.loop ? <p className="mt-6 text-[13.5px] text-[#B8B1A3]">Largest loop: <span className="font-mono text-[12.5px]">{ff.loop.path.join(" → ")}</span>, {ff.loop.occurrences} times, {lakh(ff.loop.total_inr)}.</p> : null}
        </section>
      ) : null}

      <section id="how" className="border-t border-[#26231F] px-6 py-24 lg:px-12">
        <p className={eyebrow}>How it works</p>
        <h2 className="mt-4 text-[32px] font-medium">One file in, one sealed file out.</h2>
        <ol className="mt-12 grid gap-10 sm:grid-cols-2 lg:grid-cols-4">
          {[
            ["Read", "Account Aggregator JSON, CSV or a PDF statement, plus GSTR-1, 2B and 3B."],
            ["Separate", "Each transaction is classified: revenue, suppliers, owner drawings, informal EMIs, tax, circular transfers."],
            ["Stress", "Cash flow is forecast with an honest uncertainty band and stress-tested to a safe loan amount."],
            ["Seal", "The evidence goes into a signed Merkle tree. A maker recommends, a different checker confirms, and every step is logged."],
          ].map(([t, d], i) => (
            <li key={t}><div className="font-mono text-[12px] text-[#8A8478]">0{i + 1}</div><div className="mt-2 text-[18px] font-medium">{t}</div><p className="mt-2 text-[14px] leading-relaxed text-[#B8B1A3]">{d}</p></li>
          ))}
        </ol>
      </section>

      <section id="verify" className="border-t border-[#26231F] px-6 py-24 lg:px-12">
        <div className="grid gap-12 lg:grid-cols-2">
          <div>
            <p className={eyebrow}>Verification</p>
            <h2 className="mt-4 text-[32px] font-medium leading-tight">Your partner bank checks the file. It does not have to trust it.</h2>
            <p className="mt-5 text-[15px] leading-relaxed text-[#B8B1A3]">
              Each passport carries a Merkle root and an Ed25519 signature. Change one rupee in one transaction and the root no longer matches.
              The verifier runs in the browser, so the bank needs nothing from us to check it.
            </p>
            <Link href="/verify" className="mt-6 inline-block border-b border-[#ECE6D8] pb-0.5 text-[14px]">Open the verifier</Link>
          </div>
          {focus ? (
            <div className="border border-[#26231F] p-6 font-mono text-[12px] leading-relaxed text-[#B8B1A3]" data-testid="landing-passport">
              <div className="text-[#8A8478]">passport · {focus.name}</div>
              <div className="mt-3 break-all"><span className="text-[#8A8478]">merkle_root </span>{focus.passport.merkle_root}</div>
              <div className="mt-2 break-all"><span className="text-[#8A8478]">signature </span>{focus.passport.signature.slice(0, 64)}…</div>
              <div className="mt-2"><span className="text-[#8A8478]">leaves </span>{focus.passport.leaf_count}</div>
              <div className="mt-2"><span className="text-[#8A8478]">model </span>{focus.passport.model_version}</div>
            </div>
          ) : null}
        </div>
      </section>

      {/* Why now: dated regulatory facts only (sources in docs/STRATEGY.md). */}
      <section className="border-t border-[#26231F] px-6 py-24 lg:px-12">
        <p className={eyebrow}>Why now</p>
        <div className="mt-8 grid gap-10 sm:grid-cols-2">
          <div><div className="text-[18px] font-medium">RBI co-lending directions, in force 1 January 2026</div><p className="mt-2 text-[14px] text-[#B8B1A3]">Co-lending partners share loans and risk, so each side has to stand behind the other&apos;s underwriting.</p></div>
          <div><div className="text-[18px] font-medium">Collateral-free MSE loans up to ₹20 lakh, from 1 April 2026</div><p className="mt-2 text-[14px] text-[#B8B1A3]">Without collateral the decision rests on cash flow, which is exactly what can be dressed up.</p></div>
        </div>
      </section>

      <section id="status" className="border-t border-[#26231F] px-6 py-24 lg:px-12">
        <p className={eyebrow}>Where we are</p>
        <h2 className="mt-4 text-[32px] font-medium">A working product, measured on synthetic data so far.</h2>
        <ul className="mt-8 max-w-[760px] list-disc space-y-3 pl-5 text-[15px] text-[#B8B1A3]">
          {m?.macro_f1 != null ? <li>Transaction classifier: macro F1 <span className="num text-[#ECE6D8]">{m.macro_f1.toFixed(3)}</span>{m.circular_recall != null ? <>, circular-transfer recall <span className="num text-[#ECE6D8]">{m.circular_recall.toFixed(3)}</span></> : null}, on held-out synthetic data.</li> : null}
          {m?.tampered_n ? <li>PDF edit detection: tested on <span className="num text-[#ECE6D8]">{m.tampered_n}</span> deliberately edited synthetic statements.</li> : null}
          <li>Not yet measured on real borrower files. A pilot on consented files is how we will measure it.</li>
          <li>Not certified or audited against any regulation. A data-protection review and single sign-on come before real data.</li>
        </ul>
        <Link href="/models" className="mt-6 inline-block border-b border-[#ECE6D8] pb-0.5 text-[14px]">Read the model card</Link>
      </section>

      <section className="border-t border-[#26231F] px-6 py-24 lg:px-12">
        <h2 className="max-w-[640px] text-[32px] font-medium leading-tight">See a complete underwriting file, end to end, in five minutes.</h2>
        <div className="mt-8 flex flex-wrap gap-3">
          <button onClick={demo} disabled={busy || demoOff} className={primary}>Try the demo workspace</button>
          <Link href="/signup" className={secondary}>Create a lender workspace</Link>
        </div>
      </section>

      {/* Page-rebuild effect, landing page only (never in app workflows). Design by Joel Califa; credit kept in the script header. */}
      <Script src="/swarm-cursors.js" strategy="lazyOnload" data-label="Watch it build" data-position="bottom-right" />
      <footer className="border-t border-[#26231F] px-6 py-8 text-[12px] text-[#8A8478] lg:px-12">
        KhataSense · prototype · synthetic demo data · output is underwriting support, not a credit decision.
      </footer>
    </div>
  );
}
