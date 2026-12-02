import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function Kpi({ label, value, sub, testId, children, meaning, verdict }: { label: string; value: string; sub?: ReactNode; testId: string; children?: ReactNode; meaning?: string; verdict?: { tone: "ok" | "watch" | "stress"; text: string } }) {
  return (
    <Card className="px-4 py-3" data-testid={testId}>
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="num mt-1 text-[22px] font-semibold leading-7">{value}</div>
      {verdict ? <div className={`mt-1 text-[12.5px] font-medium ${verdict.tone === "ok" ? "text-ok" : verdict.tone === "watch" ? "text-watch" : "text-stress"}`}>{verdict.tone === "ok" ? "✓" : "!"} {verdict.text}</div> : null}
      {sub ? <div className="mt-0.5 text-[11.5px] text-muted">{sub}</div> : null}
      {meaning ? <div className="mt-2 border-t border-line pt-2 text-[12px] leading-snug text-muted">{meaning}</div> : null}
      {children}
    </Card>
  );
}
