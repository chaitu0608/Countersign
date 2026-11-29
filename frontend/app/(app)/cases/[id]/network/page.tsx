"use client";
import "@xyflow/react/dist/style.css";
import { BarChart } from "@tremor/react";
import { Background, Controls, MarkerType, ReactFlow, type Edge, type Node } from "@xyflow/react";
import { useMemo } from "react";
import { CaseShell } from "@/components/case-shell";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi } from "@/components/use-api";
import { api } from "@/lib/api";
import type { Network, Reconciliation } from "@/lib/types";
import { inr, lakh, pct } from "@/lib/utils";

export default function NetworkPage({ params }: { params: { id: string } }) {
  return <CaseShell id={params.id}>{() => <View id={params.id} />}</CaseShell>;
}

function View({ id }: { id: string }) {
  const { data: r, error } = useApi(() => api.result(id), [id]);
  const { data: net } = useApi(() => api.network(id), [id]);
  if (error) return <p className="text-stress">{error}</p>;
  if (!r || !net) return <p className="text-muted">Loading…</p>;
  const rec = r.reconciliation;
  return (
    <div className="space-y-4">
      <div className="grid gap-3 md:grid-cols-5">
        {[
          ["GST-to-bank ratio", rec.gst_bank_reconciliation_ratio === null ? "—" : rec.gst_bank_reconciliation_ratio.toFixed(2), "gst-ratio"],
          ["Invoice match (due >45 d)", pct(rec.invoice_match_rate), "match-rate"],
          ["ITC 3B vs 2B", rec.itc_mismatch_pct === null ? "—" : `${rec.itc_mismatch_pct.toFixed(1)}%`, "itc-variance"],
          ["Filing discipline", rec.filing_discipline_score.toFixed(0), "filing"],
          ["Receivables > 45 d", lakh(rec.receivables_gt_45d_inr), "recv-45"],
        ].map(([l, v, t]) => (
          <Card key={t} className="px-4 py-3" data-testid={`gst-${t}`}><div className="text-[11px] uppercase tracking-wide text-muted">{l}</div><div className="num mt-1 text-[20px] font-semibold">{v}</div></Card>
        ))}
      </div>
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>GSTR-3B outward vs bank credits</CardTitle></CardHeader>
          <CardBody>
            <BarChart className="h-56" data-testid="gst-chart" data={rec.monthly.map((m) => ({ month: m.period, "GSTR-3B outward": m.gstr3b_outward_inr, "Bank operating credits": m.bank_operating_credits_inr, "Bank circular credits": m.bank_circular_credits_inr }))}
              index="month" categories={["GSTR-3B outward", "Bank operating credits", "Bank circular credits"]} colors={["neutral", "stone", "sky"]} valueFormatter={(v: number) => lakh(v)} showAnimation={false} yAxisWidth={72} />
          </CardBody>
        </Card>
        <Card>
          <CardHeader><CardTitle>Input tax credit: claimed (3B) vs available (2B)</CardTitle></CardHeader>
          <CardBody>
            <BarChart className="h-56" data={rec.monthly.map((m) => ({ month: m.period, "ITC claimed in 3B": m.itc_3b_inr, "ITC available in 2B": m.itc_2b_inr }))}
              index="month" categories={["ITC claimed in 3B", "ITC available in 2B"]} colors={["stone", "neutral"]} valueFormatter={(v: number) => lakh(v)} showAnimation={false} yAxisWidth={72} />
          </CardBody>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.5fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Counterparty network</CardTitle><span className="text-[11px] text-muted"><span className="num">{net.cycle_count}</span> circular loops · dashed edges are inferred from matched-amount pairs</span></CardHeader>
          <div className="h-[520px]" data-testid="network-graph"><Graph net={net} /></div>
        </Card>
        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>Circular loops (≤ 72 h)</CardTitle><Badge tone={net.cycle_count ? "stress" : "ok"} className="num" data-testid="cycle-count">{net.cycle_count}</Badge></CardHeader>
            <CardBody className="max-h-[230px] space-y-2 overflow-auto text-[12px]">
              {net.cycles.length === 0 ? <p className="text-ok">No round-tripping loops detected.</p> : net.cycles.map((c, i) => (
                <div key={i} className="rounded border border-stress/30 bg-stress/10/40 px-2 py-1.5" data-testid="cycle-row">
                  <div className="flex justify-between"><Badge tone="stress">{c.kind}</Badge><span className="num">{lakh(c.total_inr)} · {c.occurrences}×</span></div>
                  <div className="mt-1 truncate text-[11.5px]" title={c.path.join(" → ")}>{c.path.join(" → ")}</div>
                  <div className="num text-[11px] text-muted">fastest return {Math.min(...c.legs.map((l) => l.hours))} h</div>
                </div>
              ))}
            </CardBody>
          </Card>
          <Concentration rec={rec} net={net} />
        </div>
      </div>
      <Card>
        <CardHeader><CardTitle>Receivables aging · Section 43B(h) context</CardTitle><span className="num text-[11px] text-muted">{rec.open_invoices.length} open GSTR-1 invoices</span></CardHeader>
        <div className="max-h-[320px] overflow-auto">
          <table className="w-full text-[12px]" data-testid="aging-table">
            <thead className="sticky top-0 bg-card text-left text-[11px] uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-4 py-2 font-medium">Invoice</th><th className="px-2 font-medium">Buyer</th><th className="px-2 font-medium">Date</th><th className="px-2 text-right font-medium">Outstanding</th><th className="px-2 text-right font-medium">Age</th><th className="px-4 font-medium">Bucket</th></tr></thead>
            <tbody>{rec.open_invoices.slice(0, 120).map((o) => (
              <tr key={o.inum} className="border-b border-line last:border-0"><td className="num px-4 py-1.5">{o.inum}</td><td className="px-2">{o.buyer}</td><td className="num px-2">{o.invoice_date}</td><td className="num px-2 text-right">{inr(o.outstanding_inr)}</td><td className="num px-2 text-right">{o.age_days} d</td><td className="px-4"><Badge tone={o.age_days > 90 ? "stress" : o.age_days > 45 ? "watch" : "neutral"}>{o.bucket}</Badge></td></tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function Concentration({ rec, net }: { rec: Reconciliation; net: Network }) {
  const b = net.buyer_concentration;
  return (
    <Card>
      <CardHeader><CardTitle>Buyer concentration</CardTitle><span className="num text-[11px] text-muted">HHI {b.hhi.toFixed(0)}</span></CardHeader>
      <CardBody className="space-y-1 text-[12px]" data-testid="concentration">
        {b.top.map((t) => (
          <div key={t.name} className="grid grid-cols-[1fr_120px_52px] items-center gap-2"><span className="truncate">{t.name}</span><div className="h-2 rounded bg-subtle"><div className={`h-full rounded ${t.share > 0.6 ? "bg-red-600" : "bg-ink"}`} style={{ width: `${t.share * 100}%` }} /></div><span className="num text-right">{pct(t.share, 0)}</span></div>
        ))}
        <p className="pt-1 text-[11px] text-muted">Top-3 share <span className="num">{pct(b.top3_share, 0)}</span> · GSTR-1 B2B value <span className="num">{lakh(rec.gstr1_b2b_value_inr)}</span></p>
      </CardBody>
    </Card>
  );
}

const KIND_COLOR: Record<string, string> = { self: "#ECE6D8", buyer: "#8CC6A0", supplier: "#8A8478", circular: "#86B6F0", lender: "#E3B36B", personal: "#C9A46A", tax: "#6F6A60", other: "#4A463F" };

function Graph({ net }: { net: Network }) {
  const { nodes, edges } = useMemo(() => {
    const flow = (n: Network["nodes"][number]) => n.inflow + n.outflow;
    const keep = new Set<string>(["SELF"]);
    net.nodes.filter((n) => n.in_cycle).forEach((n) => keep.add(n.id));
    [...net.nodes].filter((n) => n.id !== "SELF").sort((a, b) => flow(b) - flow(a)).slice(0, 26).forEach((n) => keep.add(n.id));
    const list = net.nodes.filter((n) => keep.has(n.id) && n.id !== "SELF");
    const maxFlow = Math.max(1, ...list.map(flow));
    const nodes: Node[] = [{ id: "SELF", position: { x: 0, y: 0 }, data: { label: "MSME (self)" }, style: { background: "#ECE6D8", color: "#0A0908", border: "none", borderRadius: 0, fontSize: 11, width: 110 } }];
    list.forEach((n, i) => {
      const a = (2 * Math.PI * i) / list.length;
      const rad = n.in_cycle ? 190 : 300;
      nodes.push({ id: n.id, position: { x: Math.cos(a) * rad, y: Math.sin(a) * rad }, data: { label: n.label },
        style: { fontSize: 10, width: 120 + 40 * (flow(n) / maxFlow), border: `1px solid ${n.in_cycle ? "#86B6F0" : KIND_COLOR[n.kind] ?? "#4A463F"}`, borderRadius: 0, background: n.in_cycle ? "rgba(134,182,240,0.12)" : "#11100E", color: "#ECE6D8" } });
    });
    const edges: Edge[] = net.edges.filter((e) => keep.has(e.source) && keep.has(e.target)).map((e, i) => ({
      id: `e${i}`, source: e.source, target: e.target, animated: e.circular, label: lakh(e.amount),
      labelStyle: { fontSize: 9, fontFamily: "JetBrains Mono" }, markerEnd: { type: MarkerType.ArrowClosed, color: e.circular ? "#86B6F0" : "#4A463F" },
      style: { stroke: e.circular ? "#86B6F0" : "#3A362F", strokeWidth: e.circular ? 2 : 1, strokeDasharray: e.inferred ? "4 3" : undefined },
    }));
    return { nodes, edges };
  }, [net]);
  return (
    <ReactFlow nodes={nodes} edges={edges} fitView minZoom={0.2} proOptions={{ hideAttribution: true }} nodesConnectable={false}>
      <Background gap={20} color="#1A1815" />
      <Controls showInteractive={false} />
    </ReactFlow>
  );
}
