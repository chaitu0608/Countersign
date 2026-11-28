import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";

export function Kpi({ label, value, sub, testId, children }: { label: string; value: string; sub?: ReactNode; testId: string; children?: ReactNode }) {
  return (
    <Card className="px-4 py-3" data-testid={testId}>
      <div className="text-[11px] font-medium uppercase tracking-wide text-muted">{label}</div>
      <div className="num mt-1 text-[22px] font-semibold leading-7">{value}</div>
      {sub ? <div className="mt-0.5 text-[11.5px] text-muted">{sub}</div> : null}
      {children}
    </Card>
  );
}
