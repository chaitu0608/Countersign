"use client";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi } from "@/components/use-api";
import { api } from "@/lib/api";
import type { ReadinessItem } from "@/lib/types";

const TONE: Record<ReadinessItem["status"], BadgeTone> = { READY: "ok", PARTIAL: "watch", MISSING: "stress" };

export default function ReadinessPage() {
  const { data: r, error } = useApi(() => api.readiness(), []);
  if (error) return <p className="text-stress">{error}</p>;
  if (!r) return <p className="text-muted">Loading…</p>;
  const areas = Array.from(new Set(r.items.map((i) => i.area)));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold">Bank readiness</h1>
          <p className="text-[12.5px] text-muted">What works, what is partial and what is missing before this could make a real lending decision. Live accuracy figures come from the model benchmarks.</p>
        </div>
        <div className="flex gap-2" data-testid="readiness-counts">
          <Badge tone="ok" className="num">{r.counts.READY} ready</Badge><Badge tone="watch" className="num">{r.counts.PARTIAL} partial</Badge><Badge tone="stress" className="num">{r.counts.MISSING} missing</Badge>
        </div>
      </div>
      <Card className="border-amber-200 bg-amber-50/60 px-4 py-3 text-[13px] font-medium text-watch" data-testid="verdict">{r.verdict}</Card>
      {areas.map((area) => (
        <Card key={area}>
          <CardHeader><CardTitle>{area}</CardTitle></CardHeader>
          <div className="overflow-x-auto">
            <table className="w-full text-[12.5px]">
              <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="w-56 px-4 py-2 font-medium">Item</th><th className="w-24 px-2 font-medium">Status</th><th className="px-2 font-medium">Finding</th><th className="px-2 font-medium">Impact</th><th className="px-4 font-medium">Next step</th></tr></thead>
              <tbody>{r.items.filter((i) => i.area === area).map((i) => (
                <tr key={i.item} className="border-b border-line align-top last:border-0">
                  <td className="px-4 py-2 font-medium">{i.item}</td><td className="px-2 py-2"><Badge tone={TONE[i.status]}>{i.status}</Badge></td>
                  <td className="px-2 py-2">{i.finding}</td><td className="px-2 py-2 text-muted">{i.impact}</td><td className="px-4 py-2">{i.next_step}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Card>
      ))}
    </div>
  );
}
