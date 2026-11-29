"use client";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi } from "@/components/use-api";
import { api } from "@/lib/api";

export default function AuditPage() {
  const { data: a, error } = useApi(() => api.audit(), []);
  if (error) return <p className="text-stress">{error}</p>;
  if (!a) return <p className="text-muted">Loading…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div><h1 className="text-[20px] font-semibold">Audit log</h1><p className="text-[12.5px] text-muted">Every analysis and credit decision, append-only. Each event commits to the hash of the one before it, so editing history breaks the chain.</p></div>
        <Badge tone={a.chain.valid ? "ok" : "stress"} className="num" data-testid="chain-status">{a.chain.valid ? `Chain intact · ${a.chain.events} events` : `Chain broken at #${a.chain.broken_at_seq}`}</Badge>
      </div>
      <Card>
        <CardHeader><CardTitle>Events (newest first)</CardTitle></CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-[12px]">
            <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-4 py-2 font-medium">#</th><th className="px-2 font-medium">Time</th><th className="px-2 font-medium">Actor</th><th className="px-2 font-medium">Action</th><th className="px-2 font-medium">Case</th><th className="px-2 font-medium">Detail</th><th className="px-4 font-medium">Hash</th></tr></thead>
            <tbody>{a.events.map((e) => (
              <tr key={e.seq} className="border-b border-line last:border-0">
                <td className="num px-4 py-1.5">{e.seq}</td><td className="num px-2">{e.created_at.slice(0, 19).replace("T", " ")}</td>
                <td className="px-2">{e.actor} <span className="text-muted">({e.role.toLowerCase()})</span></td><td className="px-2">{e.action.replaceAll("_", " ").toLowerCase()}</td>
                <td className="px-2">{e.case_id ? <Link href={`/cases/${e.case_id}/decision`} className="num underline">{e.case_id.slice(0, 8)}</Link> : "—"}</td>
                <td className="max-w-[320px] truncate px-2 text-muted">{String(e.payload.reason ?? "") || Object.entries(e.payload).map(([k, v]) => `${k} ${String(v)}`).join(" · ")}</td>
                <td className="num px-4 text-muted">{e.hash.slice(0, 12)}…</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
