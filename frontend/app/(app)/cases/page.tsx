"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type DragEvent } from "react";
import { BandBadge } from "@/components/band";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import type { CaseInfo, DemoBundle } from "@/lib/types";
import { lakh } from "@/lib/utils";

type Slot = "bank_statement" | "bank_pdf" | "gstr1" | "gstr3b" | "gstr2b";
const SLOTS: { key: Slot; label: string; hint: string; required: boolean }[] = [
  { key: "bank_statement", label: "Bank statement", hint: "ReBIT AA deposit JSON or CSV", required: true },
  { key: "bank_pdf", label: "Statement PDF", hint: "For tamper forensics", required: false },
  { key: "gstr1", label: "GSTR-1", hint: "JSON", required: true },
  { key: "gstr3b", label: "GSTR-3B", hint: "JSON", required: true },
  { key: "gstr2b", label: "GSTR-2B", hint: "JSON", required: true },
];

function guessSlot(name: string): Slot | null {
  const n = name.toLowerCase();
  if (n.endsWith(".pdf")) return "bank_pdf";
  if (n.includes("gstr1") || n.includes("gstr-1")) return "gstr1";
  if (n.includes("3b")) return "gstr3b";
  if (n.includes("2b")) return "gstr2b";
  if (n.endsWith(".csv") || n.includes("aa") || n.includes("bank") || n.includes("deposit")) return "bank_statement";
  return null;
}

export default function Home() {
  const router = useRouter();
  const [bundles, setBundles] = useState<DemoBundle[]>([]);
  const [cases, setCases] = useState<CaseInfo[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [files, setFiles] = useState<Partial<Record<Slot, File>>>({});
  const [name, setName] = useState("");
  const [drag, setDrag] = useState(false);

  const refresh = useCallback(() => { api.cases().then(setCases).catch((e: unknown) => setErr(String(e))); }, []);
  useEffect(() => { api.demoBundles().then(setBundles).catch((e: unknown) => setErr(String(e))); refresh(); }, [refresh]);
  useEffect(() => {
    if (!cases.some((c) => c.status === "QUEUED" || c.status === "RUNNING")) return;
    const t = setTimeout(refresh, 1500);
    return () => clearTimeout(t);
  }, [cases, refresh]);

  const launch = async (key: string) => {
    setBusy(key); setErr(null);
    try { const r = await api.createDemo(key); router.push(`/cases/${r.id}`); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(null); }
  };
  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault(); setDrag(false);
    const next = { ...files };
    Array.from(e.dataTransfer.files).forEach((f) => { const s = guessSlot(f.name); if (s) next[s] = f; });
    setFiles(next);
  };
  const ready = SLOTS.every((s) => !s.required || files[s.key]) && name.trim().length > 1;
  const submit = async () => {
    const fd = new FormData();
    fd.append("name", name.trim());
    SLOTS.forEach((s) => { const f = files[s.key]; if (f) fd.append(s.key, f); });
    setBusy("upload"); setErr(null);
    try { const r = await api.upload(fd); router.push(`/cases/${r.id}`); } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setBusy(null); }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-[20px] font-semibold">Case intake</h1>
        <p className="mt-0.5 text-[12.5px] text-muted">Bank statement and GST returns in; categorized ledger, GST triangulation, forensics, score and a signed passport out.</p>
      </div>
      {err ? <p className="rounded-md border border-stress/40 bg-stress/10 px-3 py-2 text-[12px] text-stress">{err}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[1.35fr_1fr]">
        <Card>
          <CardHeader><CardTitle>Demo cases</CardTitle><span className="text-[11px] text-muted">Synthetic 6-month bundles, run through the live pipeline</span></CardHeader>
          <div className="divide-y divide-line">
            {bundles.map((b) => (
              <div key={b.key} className="flex items-center justify-between gap-3 px-4 py-3" data-testid={`demo-${b.key}`}>
                <div className="min-w-0">
                  <div className="font-medium">{b.name}</div>
                  <div className="text-[11.5px] text-muted">{b.sector} · {b.city} · <span className="num">{b.gstin}</span></div>
                  <div className="num mt-0.5 text-[11px] text-muted">{b.files.length} files · {b.period[0]} → {b.period[1]}</div>
                </div>
                <Button variant="primary" size="sm" onClick={() => launch(b.key)} disabled={busy !== null} data-testid={`launch-${b.key}`}>{busy === b.key ? "Starting…" : "Run analysis"}</Button>
              </div>
            ))}
          </div>
        </Card>

        <Card>
          <CardHeader><CardTitle>Upload a case</CardTitle></CardHeader>
          <CardBody className="space-y-3">
            <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Borrower legal name" className="h-8 w-full rounded-md border border-line px-2.5 text-[12.5px] outline-none focus:border-ink" aria-label="Borrower legal name" />
            <div onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)} onDrop={onDrop}
              className={`rounded-md border border-dashed px-3 py-4 text-center text-[12px] ${drag ? "border-ink bg-subtle" : "border-line"}`}>
              Drop statement and GST files here, or pick each below
            </div>
            <div className="space-y-1.5">
              {SLOTS.map((s) => (
                <label key={s.key} className="flex items-center justify-between gap-2 text-[12px]">
                  <span className="w-28 shrink-0">{s.label}{s.required ? "" : " (opt.)"}</span>
                  <span className="num flex-1 truncate text-[11px] text-muted">{files[s.key]?.name ?? s.hint}</span>
                  <input type="file" className="w-[92px] text-[11px] file:mr-1 file:rounded file:border file:border-line file:bg-card file:px-1.5 file:text-[11px]"
                    onChange={(e) => { const f = e.target.files?.[0]; if (f) setFiles({ ...files, [s.key]: f }); }} aria-label={s.label} />
                </label>
              ))}
            </div>
            <Button variant="primary" className="w-full" disabled={!ready || busy !== null} onClick={submit}>{busy === "upload" ? "Uploading…" : "Analyze upload"}</Button>
          </CardBody>
        </Card>
      </div>

      <Card>
        <CardHeader><CardTitle>Recent cases</CardTitle><span className="num text-[11px] text-muted">{cases.length}</span></CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-[12.5px]">
            <thead className="text-left text-[11px] uppercase tracking-wide text-muted">
              <tr className="border-b border-line"><th className="px-4 py-2 font-medium">Borrower</th><th className="px-2 font-medium">Status</th><th className="px-2 text-right font-medium">Score</th><th className="px-2 text-right font-medium">DSCR</th><th className="px-2 text-right font-medium">Operating revenue</th><th className="px-2 text-right font-medium">Integrity</th><th className="px-4 font-medium">Band</th></tr>
            </thead>
            <tbody>
              {cases.map((c) => (
                <tr key={c.id} className="border-b border-line last:border-0 hover:bg-subtle">
                  <td className="px-4 py-2"><Link href={`/cases/${c.id}`} className="font-medium hover:underline">{c.entity.name}</Link></td>
                  <td className="px-2">{c.status === "COMPLETE" ? <Badge tone="ok">Complete</Badge> : <Badge>{c.status === "RUNNING" ? `${c.progress}%` : c.status}</Badge>}</td>
                  <td className="num px-2 text-right">{c.summary?.credit_score ?? "—"}</td>
                  <td className="num px-2 text-right">{c.summary ? c.summary.adjusted_dscr.toFixed(2) : "—"}</td>
                  <td className="num px-2 text-right">{c.summary ? lakh(c.summary.true_operating_revenue_inr) : "—"}</td>
                  <td className="num px-2 text-right">{c.summary ? c.summary.document_integrity_score : "—"}</td>
                  <td className="px-4">{c.summary ? <BandBadge band={c.summary.ews_band} /> : null}</td>
                </tr>
              ))}
              {cases.length === 0 ? <tr><td colSpan={7} className="px-4 py-6 text-center text-muted">No cases yet. Run a demo case above.</td></tr> : null}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
