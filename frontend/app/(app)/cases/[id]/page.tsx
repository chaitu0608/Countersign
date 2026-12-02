"use client";
import { SignalList, signalsFor } from "@/components/signal-list";
import { AreaChart, BarChart } from "@tremor/react";
import { useEffect, useState } from "react";
import { BandBadge, CATEGORY_LABEL } from "@/components/band";
import { CaseShell } from "@/components/case-shell";
import { ShapWaterfall } from "@/components/charts/shap-waterfall";
import { Kpi } from "@/components/kpi";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { useApi } from "@/components/use-api";
import { api } from "@/lib/api";
import type { ResultPayload, StressResult } from "@/lib/types";
import { fixed, inr, lakh, pct } from "@/lib/utils";

export default function CasePage({ params }: { params: { id: string } }) {
  return <CaseShell id={params.id}>{() => <Dashboard id={params.id} />}</CaseShell>;
}

function Dashboard({ id }: { id: string }) {
  const { data: r, error } = useApi(() => api.result(id), [id]);
  if (error) return <p className="text-stress">{error}</p>;
  if (!r) return <p className="text-muted">Loading result…</p>;
  const m = r.metrics;
  const months = r.forecast.history;
  const fan = [
    ...months.map((h) => ({ month: h.month, Actual: Math.round(h.nocf), P10: null as number | null, P50: null as number | null, P90: null as number | null })),
    ...[1, 2, 3].map((k) => ({ month: `+${k} mo`, Actual: null as number | null, P10: Math.round(r.forecast.p10_inr / 3), P50: Math.round(r.forecast.p50_inr / 3), P90: Math.round(r.forecast.p90_inr / 3) })),
  ];
  // lead with a specific finding; the score summary is the fallback
  const all = signalsFor(id, r);
  const sig = [...all.filter((x) => x.source !== "Model estimate" || !x.title.startsWith("Credit readiness")), ...all.filter((x) => x.title.startsWith("Credit readiness"))];
  const limit = r.stress_baseline.safe_sanction_limit_inr;
  const tone = r.ews_band === "STABLE" ? "ok" : r.ews_band === "WATCHLIST" ? "watch" : "stress";
  const headline = r.ews_band === "STABLE" ? "Looks lendable on cash flow." : r.ews_band === "WATCHLIST" ? "Lendable only after the checks below." : "Do not lend on this file as it stands.";
  return (
    <div className="space-y-4">
      <div className={`border-l-2 bg-card px-4 py-3 ${tone === "ok" ? "border-ok" : tone === "watch" ? "border-watch" : "border-stress"}`} data-testid="bottom-line">
        <div className="hud text-muted">Bottom line</div>
        <p className="mt-1 text-[15px]"><b className={tone === "ok" ? "text-ok" : tone === "watch" ? "text-watch" : "text-stress"}>{headline}</b>{" "}
          Real revenue is <span className="num">{lakh(m.true_operating_revenue_inr)}</span> of <span className="num">{lakh(m.gross_credits_inr)}</span> credited; stress-tested safe loan amount <span className="num">{lakh(limit)}</span>.
          {sig[0] ? <> First check: <span className="text-ink">{sig[0].title.toLowerCase()}</span> ({sig[0].next.charAt(0).toLowerCase() + sig[0].next.slice(1)})</> : <> No warning signals fired.</>}
        </p>
        <p className="mt-1 text-[11.5px] text-muted">Decision support from synthetic-trained models; a maker recommends and a different checker decides.</p>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <Kpi testId="kpi-revenue" label="True operating revenue" meaning="Money from real sales only, after removing circular transfers and other non-trade credits." verdict={m.circular_credits_inr / Math.max(1, m.gross_credits_inr) > 0.1 ? { tone: "watch", text: `Only ${pct(m.true_operating_revenue_inr / Math.max(1, m.gross_credits_inr), 0)} of credits are real sales` } : { tone: "ok", text: "Credits are mostly real sales" }} value={lakh(m.true_operating_revenue_inr)} sub={<>monthly <span className="num">{lakh(m.true_operating_revenue_monthly_inr)}</span> · gross credits <span className="num">{lakh(m.gross_credits_inr)}</span></>} />
        <Kpi testId="kpi-dscr" label="Adjusted DSCR" meaning="Cash left each month for every ₹1 of debt payments, including hidden informal EMIs. Lenders usually want 1.25 or more." verdict={m.adjusted_dscr >= 1.25 ? { tone: "ok", text: "Comfortable repayment cover" } : m.adjusted_dscr >= 1 ? { tone: "watch", text: "Thin repayment cover" } : { tone: "stress", text: "Cash does not cover debt payments" }} value={fixed(m.adjusted_dscr, 2)} sub={<>EMI detected <span className="num">{inr(m.detected_emi_monthly_inr)}</span>/mo</>} />
        <Kpi testId="kpi-score" label="Credit readiness (300–900)" meaning="A summary of the file. Every point is explained in Score attribution below; it supports the decision, it does not make it." value={String(r.score)} sub={<span className="flex items-center gap-1.5"><BandBadge band={r.ews_band} /> P(stress 12m) <span className="num">{pct(m.p_stress_12m)}</span></span>} />
        <Kpi testId="kpi-integrity" label="Document integrity" meaning="How likely the statement PDF is untouched, from font, metadata and balance checks. Below 80 needs a fresh statement." verdict={m.document_integrity_score >= 80 ? { tone: "ok", text: "No signs of editing" } : { tone: "stress", text: "Statement may have been edited" }} value={`${m.document_integrity_score}/100`} sub={<>{r.pdf_forensics.forensic_flags.length} forensic flags · {m.abb_inr < 0 ? "avg overdraft" : "ABB"} <span className={m.abb_inr < 0 ? "num text-stress" : "num"}>{lakh(Math.abs(m.abb_inr))}</span></>} />
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Net operating cash flow · 90-day forecast</CardTitle><span className="num text-[11px] text-muted">P10 {lakh(r.forecast.p10_inr)} · P50 {lakh(r.forecast.p50_inr)} · P90 {lakh(r.forecast.p90_inr)}</span></CardHeader>
          <CardBody>
            <AreaChart data-testid="forecast-chart" className="h-56" data={fan} index="month" categories={["Actual", "P90", "P50", "P10"]} colors={["stone", "sky", "neutral", "sky"]}
              valueFormatter={(v: number) => lakh(v)} showLegend connectNulls={false} showAnimation={false} yAxisWidth={72} />
            <p className="mt-1 text-[11px] text-muted">Monthly NOCF = operating revenue − supplier COGS − tax. Forecast months show the 90-day quantiles split evenly; band widened by split-conformal calibration.</p>
          </CardBody>
        </Card>
        <Card>
          <CardHeader><CardTitle>Score attribution (SHAP)</CardTitle></CardHeader>
          <CardBody><ShapWaterfall shap={r.shap} /></CardBody>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
        <StressPanel id={id} base={r.stress_baseline} />
        <Card>
          <CardHeader><CardTitle>Risk signals</CardTitle><BandBadge band={r.ews_band} /></CardHeader>
          <CardBody className="space-y-3">
            <SignalList id={id} r={r} />
            <table className="w-full text-[12px]">
              <tbody>
                {Object.entries(m.category_totals_inr).map(([k, v]) => (
                  <tr key={k} className="border-b border-line last:border-0"><td className="py-1">{CATEGORY_LABEL[k]}</td><td className="num py-1 text-right text-muted">{m.category_counts[k as keyof typeof m.category_counts]}</td><td className="num py-1 text-right">{lakh(v)}</td></tr>
                ))}
              </tbody>
            </table>
            <div className="text-[12px]">
              <div className="mb-1 font-medium">Anomalous days ({r.anomalies.flagged_days.length})</div>
              <div className="flex flex-wrap gap-1">{r.anomalies.flagged_days.slice(0, 8).map((d) => <Badge key={d.date} tone={d.reasons.includes("STATISTICAL_OUTLIER") ? "neutral" : "watch"} className="num">{d.date} · {d.reasons.join(", ")}</Badge>)}</div>
            </div>
            <MemoButton id={id} />
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function StressPanel({ id, base }: { id: string; base: StressResult }) {
  const [churn, setChurn] = useState(0);
  const [delay, setDelay] = useState(0);
  const [bps, setBps] = useState(0);
  const [res, setRes] = useState<StressResult>(base);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (churn === 0 && delay === 0 && bps === 0) { setRes(base); return; }
    setBusy(true);
    const t = setTimeout(() => {
      api.stress(id, { buyer_churn_pct: churn, receivable_delay_days: delay, rate_shock_bps: bps }).then(setRes).finally(() => setBusy(false));
    }, 250);
    return () => clearTimeout(t);
  }, [id, churn, delay, bps, base]);
  return (
    <Card data-testid="stress-panel">
      <CardHeader><CardTitle>Monte Carlo stress test</CardTitle><span className="num text-[11px] text-muted">{res.n_paths.toLocaleString("en-IN")} paths{busy ? " · running" : ""}</span></CardHeader>
      <CardBody className="grid gap-4 md:grid-cols-[1fr_1.1fr]">
        <div className="space-y-4">
          <Slider testId="slider-churn" label="Top-buyer churn probability" value={churn} min={0} max={100} step={5} unit="%" onChange={setChurn} />
          <Slider testId="slider-delay" label="Receivable delay" value={delay} min={0} max={120} step={5} unit=" d" onChange={setDelay} />
          <Slider testId="slider-bps" label="Interest-rate shock" value={bps} min={0} max={600} step={25} unit=" bps" onChange={setBps} />
          <table className="w-full text-[12px]">
            <tbody>
              <tr className="border-b border-line"><td className="py-1 text-muted">Stressed DSCR P10 / P50</td><td className="num py-1 text-right" data-testid="stress-dscr">{fixed(res.stressed_dscr_p10)} / {fixed(res.stressed_dscr_p50)}</td></tr>
              <tr className="border-b border-line"><td className="py-1 text-muted">P(DSCR &lt; 1)</td><td className="num py-1 text-right">{pct(res.prob_dscr_below_1)}</td></tr>
              <tr className="border-b border-line"><td className="py-1 text-muted">Cash-breach probability</td><td className="num py-1 text-right" data-testid="stress-breach">{pct(res.cash_breach_probability)}</td></tr>
              <tr><td className="py-1 text-muted">Safe sanction limit</td><td className="num py-1 text-right font-semibold" data-testid="stress-limit">{inr(res.safe_sanction_limit_inr)}</td></tr>
            </tbody>
          </table>
          <div className="text-[11.5px]">{res.collateral_free_tier ? <Badge tone="ok">Within ₹20 L collateral-free MSE tier</Badge> : <Badge tone={res.safe_sanction_limit_inr > 0 ? "neutral" : "stress"}>{res.safe_sanction_limit_inr > 0 ? "Above collateral-free tier" : "No safe limit under stress"}</Badge>}</div>
        </div>
        <div>
          <BarChart className="h-52" data={res.dscr_histogram.map((h) => ({ dscr: h.x.toFixed(2), paths: h.count }))} index="dscr" categories={["paths"]} colors={["stone"]} showLegend={false} showAnimation={false} yAxisWidth={40} />
          <p className="text-[11px] text-muted">Distribution of stressed DSCR for the proposed loan of <span className="num">{inr(res.inputs.proposed_loan_inr)}</span> at <span className="num">{pct(res.inputs.stressed_rate, 2)}</span>. Safe limit: largest loan with P(DSCR ≥ 1.25) ≥ 80%.</p>
        </div>
      </CardBody>
    </Card>
  );
}

function MemoButton({ id }: { id: string }) {
  const [open, setOpen] = useState(false);
  const [md, setMd] = useState<string>("");
  return (
    <>
      <Button size="sm" onClick={() => { setOpen(true); if (!md) api.memoMarkdown(id).then(setMd).catch((e: unknown) => setMd(String(e))); }} data-testid="open-memo">Co-lending credit memo</Button>
      <Sheet open={open} onOpenChange={setOpen} title="Co-lending credit appraisal memo" description="CAM + KFS summary, generated from this case">
        <pre className="num whitespace-pre-wrap text-[11.5px] leading-5">{md || "Loading…"}</pre>
      </Sheet>
    </>
  );
}

export type { ResultPayload };
