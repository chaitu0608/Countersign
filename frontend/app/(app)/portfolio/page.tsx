"use client";
import Link from "next/link";
import { useState } from "react";
import { BandBadge } from "@/components/band";
import { Kpi } from "@/components/kpi";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi } from "@/components/use-api";
import { api } from "@/lib/api";
import type { EwsBand } from "@/lib/types";
import { fixed, lakh, pct } from "@/lib/utils";

export default function PortfolioPage() {
  const { data: p, error } = useApi(() => api.portfolio(), []);
  const [band, setBand] = useState<EwsBand | "ALL">("ALL");
  if (error) return <p className="text-stress">{error}</p>;
  if (!p) return <p className="text-muted">Loading portfolio…</p>;
  const rows = p.borrowers.filter((b) => band === "ALL" || b.ews_band === band);
  return (
    <div className="space-y-4">
      <div><h1 className="text-[20px] font-semibold">Portfolio early warning</h1><p className="text-[12.5px] text-muted">Every analyzed borrower, riskiest first. Use it as the morning watchlist for the credit team.</p></div>
      <div className="grid gap-3 md:grid-cols-4">
        <Kpi testId="pf-count" label="Borrowers" value={String(p.count)} />
        <Kpi testId="pf-stress" label="High stress / watchlist" value={`${p.bands.HIGH_STRESS} / ${p.bands.WATCHLIST}`} sub={`${p.bands.STABLE} stable`} />
        <Kpi testId="pf-exposure" label="Requested exposure" value={lakh(p.requested_exposure_inr)} />
        <Kpi testId="pf-risk" label="Exposure not stable" value={lakh(p.exposure_at_risk_inr)} sub={p.requested_exposure_inr ? `${pct(p.exposure_at_risk_inr / p.requested_exposure_inr, 0)} of requested` : undefined} />
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Watchlist</CardTitle>
          <div className="flex gap-1">{(["ALL", "HIGH_STRESS", "WATCHLIST", "STABLE"] as const).map((b) => <button key={b} onClick={() => setBand(b)} className={`rounded-md border px-2 py-0.5 text-[11.5px] ${band === b ? "border-ink bg-ink text-canvas" : "border-line text-muted"}`}>{b.replace("_", " ").toLowerCase()}</button>)}</div>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]" data-testid="portfolio-table">
            <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-4 py-2 font-medium">Borrower</th><th className="px-2 font-medium">Band</th><th className="px-2 text-right font-medium">Score</th><th className="px-2 text-right font-medium">P(stress)</th><th className="px-2 text-right font-medium">DSCR</th><th className="px-2 text-right font-medium">Revenue / mo</th><th className="px-2 text-right font-medium">Circular</th><th className="px-2 text-right font-medium">Integrity</th><th className="px-2 text-right font-medium">Safe limit</th><th className="px-2 font-medium">Decision</th><th className="px-4 font-medium">Main reason</th></tr></thead>
            <tbody>{rows.map((b) => (
              <tr key={b.case_id} className="border-b border-line last:border-0 hover:bg-subtle">
                <td className="px-4 py-2"><Link href={`/cases/${b.case_id}`} className="font-medium hover:underline">{b.name}</Link><div className="text-[11px] text-muted">{b.sector} · {b.city}</div></td>
                <td className="px-2"><BandBadge band={b.ews_band} /></td>
                <td className="num px-2 text-right">{b.score}</td><td className="num px-2 text-right">{pct(b.p_stress_12m, 0)}</td>
                <td className={`num px-2 text-right ${b.adjusted_dscr < 1.25 ? "text-stress" : ""}`}>{fixed(b.adjusted_dscr)}</td>
                <td className="num px-2 text-right">{lakh(b.true_operating_revenue_monthly_inr)}</td>
                <td className={`num px-2 text-right ${b.circular_share > 0.1 ? "text-stress" : ""}`}>{pct(b.circular_share, 0)}</td>
                <td className={`num px-2 text-right ${b.document_integrity_score < 60 ? "text-stress" : ""}`}>{b.document_integrity_score}</td>
                <td className="num px-2 text-right">{lakh(b.safe_sanction_limit_inr)}</td>
                <td className="px-2"><Badge>{b.decision.replaceAll("_", " ").toLowerCase()}</Badge></td>
                <td className="px-4 text-[11.5px] text-muted">{b.ews_reasons[0]}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
