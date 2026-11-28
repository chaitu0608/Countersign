"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState, type ReactNode } from "react";
import { BandBadge } from "@/components/band";
import { Badge } from "@/components/ui/badge";
import { api } from "@/lib/api";
import type { CaseInfo } from "@/lib/types";
import { cn } from "@/lib/utils";

export function CaseShell({ id, children }: { id: string; children: (c: CaseInfo) => ReactNode }) {
  const [c, setC] = useState<CaseInfo | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const path = usePathname();
  useEffect(() => {
    let live = true;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => api.case(id).then((x) => {
      if (!live) return;
      setC(x);
      if (x.status === "QUEUED" || x.status === "RUNNING") timer = setTimeout(tick, 1200);
    }).catch((e: unknown) => live && setErr(e instanceof Error ? e.message : String(e)));
    tick();
    return () => { live = false; clearTimeout(timer); };
  }, [id]);
  if (err) return <p className="text-stress">{err}</p>;
  if (!c) return <p className="text-muted">Loading case…</p>;
  const tabs = [{ href: `/cases/${id}`, label: "Underwriting" }, { href: `/cases/${id}/ledger`, label: "Forensic ledger" }, { href: `/cases/${id}/network`, label: "GST & network" }, { href: `/cases/${id}/decision`, label: "Agents & decision" }];
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3 border-b border-line pb-3">
        <div>
          <div className="text-[11px] uppercase tracking-wide text-muted">{c.entity.sector} · {c.entity.city}</div>
          <h1 className="text-[20px] font-semibold leading-7" data-testid="entity-name">{c.entity.name}</h1>
          <div className="num mt-0.5 text-[11.5px] text-muted">GSTIN {c.entity.gstin ?? "—"} · Case {c.id.slice(0, 8)}</div>
        </div>
        <div className="flex items-center gap-2">
          {c.summary ? <BandBadge band={c.summary.ews_band} /> : <Badge>{c.status}</Badge>}
          {c.summary ? <Badge className="num">model {c.summary.model_version}</Badge> : null}
        </div>
      </div>
      <nav className="flex gap-1 text-[12.5px]">
        {tabs.map((t) => (
          <Link key={t.href} href={t.href} className={cn("rounded-md px-2.5 py-1", path === t.href ? "bg-ink text-white" : "text-muted hover:bg-subtle hover:text-ink")}>{t.label}</Link>
        ))}
      </nav>
      {c.status === "COMPLETE" ? children(c) : c.status === "FAILED" ? (
        <p className="text-stress" data-testid="case-failed">Analysis failed: {c.error}</p>
      ) : (
        <div className="rounded-md border border-line bg-card p-4" data-testid="case-progress">
          <div className="flex justify-between text-[12px]"><span>{c.stage}</span><span className="num">{c.progress}%</span></div>
          <div className="mt-2 h-1.5 rounded-full bg-line"><div className="h-full rounded-full bg-ink transition-all" style={{ width: `${c.progress}%` }} /></div>
        </div>
      )}
    </div>
  );
}
