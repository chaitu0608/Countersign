"use client";
import { Badge } from "@/components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { CATEGORY_LABEL } from "@/components/band";
import { useApi } from "@/components/use-api";
import { api } from "@/lib/api";
import type { ClassMetrics } from "@/lib/types";
import { lakh, pct } from "@/lib/utils";

export default function ModelsPage() {
  const { data: b, error } = useApi(() => api.benchmarks(), []);
  if (error) return <p className="text-stress">{error}</p>;
  if (!b) return <p className="text-muted">Loading benchmarks…</p>;
  const c = b.categorizer;
  const s = b.score_model;
  const f = b.forecaster;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold">Model card</h1>
          <p className="text-[12.5px] text-muted">Measured on held-out MSME entities never seen in training. All data is synthetic, so these numbers describe the method, not real-world accuracy.</p>
        </div>
        <div className="flex gap-2"><Badge className="num">{b.model_version}</Badge><Badge tone={b.gate.passed ? "ok" : "stress"} data-testid="gate">{b.gate.passed ? "Benchmark gate passed" : "Gate failed"}</Badge></div>
      </div>
      <div className="grid gap-3 md:grid-cols-4">
        <Stat label="Macro-F1 (test entities)" value={c.test.macro_f1.toFixed(4)} sub={`gate ≥ ${b.gate.macro_f1_min}`} testId="macro-f1" />
        <Stat label="Circular-transfer recall" value={c.test.per_class_recall.CIRCULAR_SELF_TRANSFER.toFixed(4)} sub={`gate ≥ ${b.gate.circular_recall_min}`} testId="circ-recall" />
        <Stat label="ROC-AUC (OvR macro)" value={c.test.roc_auc_ovr_macro.toFixed(4)} sub="categorizer" testId="auc" />
        <Stat label="Brier (multiclass)" value={c.test.brier_multiclass.toFixed(4)} sub="calibrated probabilities" testId="brier" />
      </div>
      <div className="grid gap-4 lg:grid-cols-[1.3fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Categorizer confusion matrix · test</CardTitle><span className="num text-[11px] text-muted">{c.test.n.toLocaleString("en-IN")} transactions</span></CardHeader>
          <CardBody className="overflow-x-auto"><Confusion m={c.test} /></CardBody>
        </Card>
        <Card>
          <CardHeader><CardTitle>Entity split and ablation</CardTitle></CardHeader>
          <CardBody className="space-y-3 text-[12px]">
            <table className="w-full"><tbody>
              {Object.entries(c.split).map(([k, v]) => <tr key={k} className="border-b border-line last:border-0"><td className="py-1 text-muted">{k.replaceAll("_", " ")}</td><td className="num py-1 text-right">{v.toLocaleString("en-IN")}</td></tr>)}
            </tbody></table>
            <table className="w-full"><thead className="text-left text-[11px] uppercase text-muted"><tr><th className="font-medium">Inputs</th><th className="text-right font-medium">Macro-F1</th><th className="text-right font-medium">Circular recall</th></tr></thead><tbody>
              <tr className="border-b border-line"><td className="py-1">Text + behavior + GST (full)</td><td className="num text-right">{c.test.macro_f1.toFixed(3)}</td><td className="num text-right">{c.test.per_class_recall.CIRCULAR_SELF_TRANSFER.toFixed(3)}</td></tr>
              {Object.entries(c.ablation_test_macro_f1).map(([k, v]) => <tr key={k} className="border-b border-line last:border-0"><td className="py-1">{k.replace("_", " ")}</td><td className="num text-right">{v.macro_f1.toFixed(3)}</td><td className="num text-right">{v.circular_recall.toFixed(3)}</td></tr>)}
            </tbody></table>
            <p className="text-[11px] text-muted">{c.model}</p>
          </CardBody>
        </Card>
      </div>
      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader><CardTitle>Credit readiness score</CardTitle></CardHeader>
          <CardBody className="text-[12px]"><KV rows={[
            ["Grouped-CV entity ROC-AUC", s.groupcv_entity_roc_auc], ["Grouped-CV entity Brier", s.groupcv_entity_brier], ["Base-rate Brier", s.groupcv_base_rate_brier],
            ["Test entity ROC-AUC (n=20)", s.test_entity_roc_auc], ["  95% bootstrap CI", Array.isArray(s.test_entity_roc_auc_95ci) ? s.test_entity_roc_auc_95ci.join(" – ") : "—"],
            ["Training entities", s.train_entities], ["SHAP max additivity error", typeof s.shap_max_additivity_error === "number" ? s.shap_max_additivity_error.toExponential(1) : "—"]]} />
            <p className="mt-2 text-[11px] text-muted">{String(s.target)}</p></CardBody>
        </Card>
        <Card>
          <CardHeader><CardTitle>90-day cash-flow forecaster</CardTitle></CardHeader>
          <CardBody className="text-[12px]"><KV rows={[
            ["P10–P90 coverage (test)", typeof f.p10_p90_coverage === "number" ? pct(f.p10_p90_coverage) : "—"], ["Target coverage", typeof f.target_coverage === "number" ? pct(f.target_coverage, 0) : "—"],
            ["P50 MAE", typeof f.mae_p50_inr === "number" ? lakh(f.mae_p50_inr) : "—"], ["Naive baseline MAE", typeof f.mae_naive_inr === "number" ? lakh(f.mae_naive_inr) : "—"],
            ["Test samples", f.test_samples]]} /><p className="mt-2 text-[11px] text-muted">{String(f.model)}</p></CardBody>
        </Card>
        <Card>
          <CardHeader><CardTitle>PDF tamper forensics</CardTitle></CardHeader>
          <CardBody className="text-[12px]"><KV rows={Object.entries(b.pdf_forensics).map(([k, v]) => [k.replaceAll("_", " "), v === null ? "—" : String(v)])} />
            <p className="mt-2 text-[11px] text-muted">Cases analyzed on this server: <span className="num">{b.cases_analyzed}</span></p></CardBody>
        </Card>
      </div>
    </div>
  );
}

function Stat({ label, value, sub, testId }: { label: string; value: string; sub: string; testId: string }) {
  return <Card className="px-4 py-3" data-testid={testId}><div className="text-[11px] uppercase tracking-wide text-muted">{label}</div><div className="num mt-1 text-[22px] font-semibold">{value}</div><div className="text-[11px] text-muted">{sub}</div></Card>;
}
function KV({ rows }: { rows: [string, string | number | number[] | null | undefined][] }) {
  return <table className="w-full"><tbody>{rows.map(([k, v]) => <tr key={k} className="border-b border-line last:border-0"><td className="py-1 text-muted">{k}</td><td className="num py-1 text-right">{v === null || v === undefined ? "—" : Array.isArray(v) ? v.join(" – ") : String(v)}</td></tr>)}</tbody></table>;
}
function Confusion({ m }: { m: ClassMetrics }) {
  const max = Math.max(...m.confusion_matrix.matrix.flat());
  return (
    <table className="text-[11.5px]" data-testid="confusion">
      <thead><tr><th className="px-1 text-left text-[10.5px] font-medium text-muted">true ↓ / pred →</th>{m.confusion_matrix.labels.map((l) => <th key={l} className="px-1 text-[10.5px] font-medium text-muted">{CATEGORY_LABEL[l].split(" ")[0]}</th>)}<th className="px-1 text-[10.5px] font-medium text-muted">Recall</th></tr></thead>
      <tbody>{m.confusion_matrix.matrix.map((row, i) => (
        <tr key={i}><td className="pr-2">{CATEGORY_LABEL[m.confusion_matrix.labels[i]]}</td>{row.map((v, j) => (
          <td key={j} className="num px-1 py-0.5 text-center" style={{ background: v === 0 ? "transparent" : i === j ? `rgba(4,120,87,${0.12 + 0.6 * (v / max)})` : `rgba(185,28,28,${0.15 + 0.6 * Math.min(1, v / 30)})` }}>{v}</td>
        ))}<td className="num px-1 text-right">{m.per_class_recall[m.confusion_matrix.labels[i]].toFixed(3)}</td></tr>
      ))}</tbody>
    </table>
  );
}
