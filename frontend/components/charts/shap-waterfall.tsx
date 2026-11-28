import type { Shap } from "@/lib/types";
import { fixed } from "@/lib/utils";

/** Waterfall: base points, then each feature's signed SHAP points; bars end exactly at the unclipped score. */
export function ShapWaterfall({ shap }: { shap: Shap }) {
  const steps: { label: string; start: number; end: number; points: number; value: number | null }[] = [];
  let run = shap.base_points;
  const ordered = [...shap.attributions].sort((a, b) => Math.abs(b.points) - Math.abs(a.points));
  for (const a of ordered) { steps.push({ label: a.label, start: run, end: run + a.points, points: a.points, value: a.value }); run += a.points; }
  const all = [shap.base_points, ...steps.map((s) => s.end), ...steps.map((s) => s.start)];
  const lo = Math.min(...all) - 10, hi = Math.max(...all) + 10;
  const x = (v: number) => ((v - lo) / (hi - lo)) * 100;
  return (
    <div className="space-y-[3px] text-[11.5px]" data-testid="shap-waterfall">
      <Row label="Base (population average)" left={0} width={x(shap.base_points)} tone="base" pts={shap.base_points} absolute />
      {steps.map((s) => (
        <Row key={s.label} label={s.label} sub={s.value} left={x(Math.min(s.start, s.end))} width={Math.max(0.4, Math.abs(x(s.end) - x(s.start)))} tone={s.points >= 0 ? "up" : "down"} pts={s.points} />
      ))}
      <Row label="Credit readiness score" left={0} width={x(shap.score_unclipped)} tone="total" pts={shap.score_unclipped} absolute />
      <p className="pt-1 text-[11px] text-muted">Score = 600 + 57.7 × log-odds(no stress). Points add up exactly: additivity error <span className="num">{shap.additivity_error.toExponential(1)}</span>.</p>
    </div>
  );
}

function Row({ label, sub, left, width, tone, pts, absolute }: { label: string; sub?: number | null; left: number; width: number; tone: "base" | "up" | "down" | "total"; pts: number; absolute?: boolean }) {
  const color = { base: "bg-zinc-300", total: "bg-ink", up: "bg-emerald-600", down: "bg-red-600" }[tone];
  return (
    <div className="grid grid-cols-[190px_1fr_64px] items-center gap-2">
      <div className="truncate" title={label}>{label}{sub !== undefined && sub !== null ? <span className="num ml-1 text-muted">({fixed(sub, 2)})</span> : null}</div>
      <div className="relative h-3.5 rounded-sm bg-subtle"><div className={`absolute top-0 h-full rounded-sm ${color}`} style={{ left: `${left}%`, width: `${width}%` }} /></div>
      <div className={`num text-right ${tone === "down" ? "text-stress" : tone === "up" ? "text-ok" : ""}`}>{absolute ? pts.toFixed(0) : `${pts >= 0 ? "+" : ""}${pts.toFixed(1)}`}</div>
    </div>
  );
}
