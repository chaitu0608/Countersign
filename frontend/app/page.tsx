"use client";
/* Landing page in the survey-instrument design language (inspired by the Norrvik template by Modulify).
   Every figure is fetched from the API; nothing here is hardcoded data. */
import Link from "next/link";
import { useEffect, useState } from "react";
import { LedgerCloud, type CloudPoint } from "@/components/ledger-cloud";
import { api } from "@/lib/api";
import type { Benchmarks, Category, Network, PortfolioResp, ResultPayload, Readiness, Txn } from "@/lib/types";
import { lakh } from "@/lib/utils";

const LANES: Category[] = ["OPERATING_REVENUE", "SUPPLIER_COGS", "PROPRIETOR_PERSONAL_DRAWING", "INFORMAL_EMI_OBLIGATION", "STATUTORY_TAX_GST", "CIRCULAR_SELF_TRANSFER"];
const mono = "font-mono text-[11px] uppercase tracking-[0.14em]";
const grp = (n: number) => Math.round(n).toLocaleString("en-IN").replace(/,/g, " ");

interface Live { bench: Benchmarks | null; pf: PortfolioResp | null; ready: Readiness | null; focus: { id: string; name: string; city: string | null; txns: Txn[]; result: ResultPayload; net: Network } | null }

export default function Landing() {
  const [live, setLive] = useState<Live>({ bench: null, pf: null, ready: null, focus: null });
  const [starting, setStarting] = useState(false);
  useEffect(() => {
    (async () => {
      const [bench, pf, ready] = await Promise.all([api.benchmarks().catch(() => null), api.portfolio().catch(() => null), api.readiness().catch(() => null)]);
      let focus: Live["focus"] = null;
      const pick = pf?.borrowers.slice().sort((a, b) => b.circular_share - a.circular_share)[0];
      if (pick) {
        const [t, r, n] = await Promise.all([api.transactions(pick.case_id), api.result(pick.case_id), api.network(pick.case_id)]);
        focus = { id: pick.case_id, name: pick.name, city: pick.city, txns: t.transactions, result: r, net: n };
      }
      setLive({ bench, pf, ready, focus });
    })();
  }, []);

  const f = live.focus;
  const t0 = f ? new Date(f.txns[0]?.ts ?? 0).getTime() : 0;
  const points: CloudPoint[] = f ? f.txns.map((t) => ({ day: (new Date(t.ts).getTime() - t0) / 86_400_000, logAmount: Math.log10(Math.max(1, t.amount)), lane: LANES.indexOf(t.category), accent: t.category === "CIRCULAR_SELF_TRANSFER" })) : [];
  const loop = f?.net.cycles[0];
  const b = live.bench;
  const runDemo = async () => { setStarting(true); const r = await api.createDemo("circular_trading_textile"); window.location.href = `/cases/${r.id}`; };

  return (
    <div className="min-h-screen bg-[#0A0908] text-[#ECE6D8]" style={{ fontFamily: '"Inter Tight", Inter, system-ui, sans-serif' }}>
      {/* header */}
      <header className="fixed inset-x-0 top-0 z-40 h-14 border-b border-[#26231F] bg-[#0A0908]/90 backdrop-blur">
        <div className="flex h-full items-center justify-between px-6 lg:px-12">
          <Link href="/" className="text-[15px] font-medium tracking-[0.16em]">KHATASENSE</Link>
          <nav className={`hidden gap-8 text-[#8A8478] md:flex ${mono}`}>
            {[["Platform", "/guide", "01"], ["Console", "/console", "02"], ["Portfolio", "/portfolio", "03"], ["Verify", "/verify", "04"], ["Model card", "/models", "05"]].map(([l, h, n]) => (
              <Link key={h} href={h} className="transition-colors duration-[420ms] ease-[cubic-bezier(.16,1,.3,1)] hover:text-[#ECE6D8]">{l}<sup className="ml-1 text-[9px]">{n}</sup></Link>
            ))}
          </nav>
          <div className={`flex items-center gap-4 ${mono}`}>
            <span className="hidden items-center gap-2 sm:flex"><span className="h-1.5 w-1.5 bg-[#86B6F0]" />{live.pf ? `${live.pf.count} borrowers live` : "connecting"}</span>
            <Link href="/cases" className="border border-[#26231F] px-4 py-2.5 transition-colors hover:border-[#ECE6D8]" data-testid="landing-open-app">Open app</Link>
          </div>
        </div>
      </header>

      {/* hero */}
      <section className="relative h-[100svh] min-h-[680px] overflow-hidden pt-14">
        <div className="absolute inset-0 pt-14">{points.length ? <LedgerCloud points={points} lanes={LANES.length} /> : null}</div>
        {/* ruler rail */}
        <div className="pointer-events-none absolute bottom-[72px] left-0 top-14 hidden w-6 border-r border-[#26231F] md:block">
          {Array.from({ length: 16 }).map((_, i) => (
            <div key={i} className="absolute left-0 flex items-center" style={{ top: `${6 + i * 6}%` }}>
              <span className="block h-px w-2 bg-[#6F6A60]" />{i % 3 === 0 ? <span className="ml-1 font-mono text-[9px] text-[#6F6A60]">{String(i + 6).padStart(2, "0")}</span> : null}
            </div>
          ))}
        </div>
        <div className={`pointer-events-none absolute left-6 top-20 md:left-12 ${mono}`}>
          <div>FIG. 01 / {f ? f.name.toUpperCase() : "LEDGER"} / POINT CLOUD</div>
          <div className="text-[#6F6A60]">{f ? `${f.txns.length} TRANSACTIONS · ${f.result.metrics.period_start} → ${f.result.metrics.period_end}` : "AWAITING FIRST CASE"}</div>
        </div>
        <div className={`pointer-events-none absolute right-6 top-20 text-right md:right-12 ${mono}`}>
          <div>X DAY · Y LOG ₹ · Z CATEGORY</div>
          <div className="text-[#6F6A60]"><span className="text-[#86B6F0]">■</span> CIRCULAR TRANSFERS</div>
        </div>
        {f && loop ? (
          <div className={`pointer-events-none absolute right-6 top-[38%] hidden border border-[#26231F] bg-[#11100E]/90 px-3 py-2 md:right-24 md:block ${mono}`}>
            <span className="text-[#86B6F0]">FLAG-01</span> CIRCULAR LOOP · {loop.kind} · {lakh(loop.total_inr)}
          </div>
        ) : null}
        {f ? (
          <div className={`pointer-events-none absolute right-6 top-[46%] hidden border border-[#26231F] bg-[#11100E]/90 px-3 py-2 md:right-40 md:block ${mono}`}>
            <span className="text-[#86B6F0]">FLAG-02</span> ITC 3B VS 2B · Δ {f.result.reconciliation.itc_mismatch_pct ?? 0}%
          </div>
        ) : null}

        <div className="relative z-10 flex h-[calc(100%-72px)] flex-col justify-center px-6 md:px-12">
          <div className={`text-[#86B6F0] ${mono}`}>(01) Underwrite / MSME / Live ledger</div>
          <h1 className="mt-5 max-w-[640px] text-[clamp(38px,5vw,64px)] font-medium leading-[0.98] tracking-[-0.03em]">
            Every rupee,<br /><span className="text-[#6F6A60]">measured and sealed.</span>
          </h1>
          <p className="mt-6 max-w-[38ch] text-[15px] leading-relaxed text-[#ECE6D8]/85">
            KhataSense reads a small business&apos;s bank statement and GST returns, strips out circular money and hidden loans, stress-tests the cash flow, and seals the result so a partner bank can verify it to the rupee.
          </p>
          <div className="mt-9 flex flex-wrap items-center gap-6">
            <Link href={f ? `/cases/${f.id}` : "/cases"} className="flex h-12 items-stretch" data-testid="landing-cta">
              <span className={`flex items-center bg-[#ECE6D8] px-5 text-[#0A0908] ${mono}`}>Open this case</span>
              <span className="flex w-12 items-center justify-center bg-[#86B6F0] text-[#0A0908]">→</span>
            </Link>
            {f ? null : <button onClick={runDemo} disabled={starting} className={`border-b border-[#ECE6D8] pb-1 ${mono}`}>{starting ? "Starting…" : "Run a demo case ↗"}</button>}
            <Link href="/console" className={`border-b border-[#ECE6D8] pb-1 ${mono}`}>Try the console ↗</Link>
          </div>
        </div>

        {/* telemetry bar */}
        <div className="absolute inset-x-0 bottom-0 z-10 grid h-[72px] grid-cols-2 border-t border-[#26231F] bg-[#11100E]/90 md:grid-cols-6" data-testid="telemetry">
          {[
            ["Categorizer macro-F1", b ? b.categorizer.test.macro_f1.toFixed(4) : "—"],
            ["Circular recall", b ? b.categorizer.test.per_class_recall.CIRCULAR_SELF_TRANSFER.toFixed(4) : "—"],
            ["Tampered PDF score", b ? `${String(b.pdf_forensics.tampered_max_score)} / 100` : "—"],
            ["Score CV AUC", b ? String(b.score_model.groupcv_entity_roc_auc) : "—"],
            ["Borrowers", live.pf ? String(live.pf.count) : "—"],
            ["Exposure at risk", live.pf ? lakh(live.pf.exposure_at_risk_inr) : "—"],
          ].map(([k, v], i) => (
            <div key={k} className={`flex flex-col justify-center border-[#26231F] px-6 ${i > 0 ? "md:border-l" : ""} ${i > 1 ? "hidden md:flex" : ""}`}>
              <span className={`truncate whitespace-nowrap text-[#8A8478] ${mono}`}>{k}</span>
              <span className="mt-1 font-mono text-[14px] tracking-[0.06em] tabular-nums">{v}</span>
            </div>
          ))}
        </div>
      </section>

      {/* problem */}
      <section className="border-t border-[#26231F] px-6 py-24 md:px-12">
        <div className="grid gap-12 md:grid-cols-[1fr_1.2fr]">
          <div>
            <div className={`flex items-center gap-3 ${mono}`}><span className="text-[#86B6F0]">02</span><span className="h-px w-10 bg-[#26231F]" />Problem</div>
            <h2 className="mt-5 text-[36px] font-medium leading-[1.08] tracking-[-0.022em]">Small-business books<br /><span className="text-[#6F6A60]">are easy to dress up.</span></h2>
            <p className="mt-5 max-w-[40ch] text-[15px] leading-relaxed text-[#ECE6D8]/85">A credit officer sees a PDF and some GST returns. Turnover can be inflated by sending money in circles, loans hide in UPI transfers, and PDFs get edited. KhataSense checks all of it in seconds and explains every number.</p>
          </div>
          <div className="self-end">
            {[["Circular trading", "A→B→A and A→B→C→A loops within 72 hours"], ["Hidden leverage", "informal EMIs and NACH bounce clusters"], ["Document tampering", "edit history, font changes, broken balances"], ["GST mismatch", "GSTR-3B ITC above GSTR-2B, unpaid invoices > 45 days"]].map(([a, d]) => (
              <div key={a} className={`flex justify-between gap-6 border-t border-[#26231F] py-4 last:border-b ${mono}`}><span>{a}</span><span className="text-right text-[#8A8478]">{d}</span></div>
            ))}
          </div>
        </div>
      </section>

      {/* agents */}
      <section className="border-t border-[#26231F] px-6 py-24 md:px-12">
        <div className={`flex items-center gap-3 ${mono}`}><span className="text-[#86B6F0]">03</span><span className="h-px w-10 bg-[#26231F]" />Agents</div>
        <h2 className="mt-5 text-[36px] font-medium leading-[1.08] tracking-[-0.022em]">Ten agents per case,<br /><span className="text-[#6F6A60]">every step on the record.</span></h2>
        <div className="mt-12 grid grid-cols-2 border-l border-t border-[#26231F] md:grid-cols-5">
          {["Intake", "Ledger", "GST", "Network", "Anomaly", "Document", "Forecast", "Risk", "Stress", "Seal"].map((a, i) => (
            <div key={a} className="border-b border-r border-[#26231F] bg-[rgba(236,230,216,0.035)] p-5">
              <div className={`text-[#6F6A60] ${mono}`}>{String(i + 1).padStart(2, "0")}</div>
              <div className="mt-6 text-[17px]">{a} agent</div>
            </div>
          ))}
        </div>
      </section>

      {/* verify + honesty */}
      <section className="border-t border-[#26231F] px-6 py-24 md:px-12">
        <div className="grid gap-12 md:grid-cols-2">
          <div>
            <div className={`flex items-center gap-3 ${mono}`}><span className="text-[#86B6F0]">04</span><span className="h-px w-10 bg-[#26231F]" />Seal</div>
            <h2 className="mt-5 text-[36px] font-medium leading-[1.08] tracking-[-0.022em]">Change one rupee.<br /><span className="text-[#6F6A60]">The seal breaks.</span></h2>
            <p className="mt-5 max-w-[40ch] text-[15px] leading-relaxed text-[#ECE6D8]/85">Every transaction and GST return becomes a leaf of an Ed25519-signed Merkle tree. A co-lending partner verifies the passport and sees exactly which row was edited.</p>
            <Link href="/verify" className={`mt-8 inline-block border-b border-[#ECE6D8] pb-1 ${mono}`}>Run the ₹1 tamper test ↗</Link>
          </div>
          <div>
            <div className={`flex items-center gap-3 ${mono}`}><span className="text-[#86B6F0]">05</span><span className="h-px w-10 bg-[#26231F]" />Honest status</div>
            <h2 className="mt-5 text-[36px] font-medium leading-[1.08] tracking-[-0.022em]">A working prototype,<br /><span className="text-[#6F6A60]">on synthetic data.</span></h2>
            <div className="mt-6" data-testid="landing-readiness">
              {live.ready ? (["READY", "PARTIAL", "MISSING"] as const).map((k) => (
                <div key={k} className={`flex justify-between border-t border-[#26231F] py-3 last:border-b ${mono}`}><span>{k.toLowerCase()}</span><span className="tabular-nums">{live.ready?.counts[k]}</span></div>
              )) : null}
            </div>
            <Link href="/readiness" className={`mt-8 inline-block border-b border-[#ECE6D8] pb-1 ${mono}`}>Read the readiness register ↗</Link>
          </div>
        </div>
      </section>

      <footer className={`flex flex-wrap justify-between gap-4 border-t border-[#26231F] px-6 py-8 text-[#6F6A60] md:px-12 ${mono}`}>
        <span>KhataSense · synthetic data · not a credit decision</span>
        <span>Design language inspired by the Norrvik template (Modulify)</span>
      </footer>
    </div>
  );
}
