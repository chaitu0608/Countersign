"use client";
import { createColumnHelper, flexRender, getCoreRowModel, getFilteredRowModel, getSortedRowModel, useReactTable, type FilterFn, type SortingState } from "@tanstack/react-table";
import { useMemo, useState } from "react";
import { CATEGORY_LABEL, CATEGORY_TONE } from "@/components/band";
import { CaseShell } from "@/components/case-shell";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { Sheet } from "@/components/ui/sheet";
import { useApi } from "@/components/use-api";
import { api } from "@/lib/api";
import { foldProof, leafHash } from "@/lib/merkle";
import type { Category, PdfForensics, Proof, Txn, TxnExplain } from "@/lib/types";
import { cn, inr, pct } from "@/lib/utils";

export default function LedgerPage({ params }: { params: { id: string } }) {
  return <CaseShell id={params.id}>{() => <Ledger id={params.id} />}</CaseShell>;
}

const CATS = Object.keys(CATEGORY_LABEL) as Category[];
const col = createColumnHelper<Txn>();
const inSet: FilterFn<Txn> = (row, id, value: string[]) => value.length === 0 || value.includes(String(row.getValue(id)));

function Ledger({ id }: { id: string }) {
  const { data, error } = useApi(() => api.transactions(id), [id]);
  const { data: result } = useApi(() => api.result(id), [id]);
  const [cats, setCats] = useState<string[]>([]);
  const [dir, setDir] = useState<string[]>([]);
  const [lowConf, setLowConf] = useState(false);
  const [q, setQ] = useState("");
  const [sorting, setSorting] = useState<SortingState>([]);
  const [sel, setSel] = useState<Txn | null>(null);

  const columns = useMemo(() => [
    col.accessor("ts", { header: "Date", cell: (c) => <span className="num">{c.getValue().slice(0, 10)}</span> }),
    col.accessor("narration", { header: "Narration", cell: (c) => <span className="block max-w-[340px] truncate" title={c.getValue()}>{c.getValue()}</span> }),
    col.accessor("counterparty", { header: "Counterparty", cell: (c) => <span className="block max-w-[180px] truncate">{c.getValue()}</span> }),
    col.accessor("type", { header: "Dir", filterFn: inSet, cell: (c) => <span className="num text-muted">{c.getValue() === "CREDIT" ? "CR" : "DR"}</span> }),
    col.accessor("amount", { header: () => <span className="block text-right">Amount</span>, cell: (c) => <span className={cn("num block text-right", c.row.original.type === "CREDIT" ? "text-ok" : "")}>{inr(c.getValue())}</span> }),
    col.accessor("category", { header: "ML category", filterFn: inSet, cell: (c) => <Badge tone={CATEGORY_TONE[c.getValue()]}>{CATEGORY_LABEL[c.getValue()]}</Badge> }),
    col.accessor("category_confidence", { header: () => <span className="block text-right">Conf.</span>, cell: (c) => <span className={cn("num block text-right", c.getValue() < 0.8 ? "text-watch" : "text-muted")}>{pct(c.getValue(), 0)}</span> }),
    col.accessor("gst_invoice_ref", { header: "GSTR-1", cell: (c) => <span className="num text-[11px] text-muted">{c.getValue() ?? ""}</span> }),
  ], []);

  const rows = useMemo(() => (data?.transactions ?? []).filter((t) => (!lowConf || t.category_confidence < 0.8) && (q === "" || `${t.narration} ${t.counterparty}`.toLowerCase().includes(q.toLowerCase()))), [data, lowConf, q]);
  // Filters must keep a stable identity across renders: a fresh array each render makes TanStack
  // re-filter and auto-reset page state on every render, which loops forever after any state change.
  const columnFilters = useMemo(() => [{ id: "category", value: cats }, { id: "type", value: dir }], [cats, dir]);
  const table = useReactTable({
    data: rows, columns, state: { sorting, columnFilters }, autoResetPageIndex: false, autoResetExpanded: false,
    onSortingChange: setSorting, getCoreRowModel: getCoreRowModel(), getFilteredRowModel: getFilteredRowModel(), getSortedRowModel: getSortedRowModel(),
  });
  if (error) return <p className="text-stress">{error}</p>;
  if (!data) return <p className="text-muted">Loading ledger…</p>;
  const counts = Object.fromEntries(CATS.map((c) => [c, data.transactions.filter((t) => t.category === c).length]));
  const visible = table.getRowModel().rows;
  const toggle = (arr: string[], v: string, set: (x: string[]) => void) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_320px]">
      <Card>
        <div className="flex flex-wrap items-center gap-1.5 border-b border-line px-3 py-2">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search narration or counterparty" className="h-7 w-56 rounded-md border border-line px-2 text-[12px] outline-none focus:border-ink" aria-label="Search" />
          {CATS.map((c) => (
            <button key={c} onClick={() => toggle(cats, c, setCats)} data-testid={`facet-${c}`}
              className={cn("rounded-md border px-2 py-0.5 text-[11.5px]", cats.includes(c) ? "border-ink bg-ink text-canvas" : "border-line text-muted hover:text-ink")}>
              {CATEGORY_LABEL[c]} <span className="num">{counts[c]}</span>
            </button>
          ))}
          {["CREDIT", "DEBIT"].map((d) => <button key={d} onClick={() => toggle(dir, d, setDir)} className={cn("rounded-md border px-2 py-0.5 text-[11.5px]", dir.includes(d) ? "border-ink bg-ink text-canvas" : "border-line text-muted")}>{d === "CREDIT" ? "Credits" : "Debits"}</button>)}
          <button onClick={() => setLowConf(!lowConf)} className={cn("rounded-md border px-2 py-0.5 text-[11.5px]", lowConf ? "border-ink bg-ink text-canvas" : "border-line text-muted")}>Confidence &lt; 80%</button>
          <span className="num ml-auto text-[11px] text-muted" data-testid="ledger-count">{visible.length} / {data.count}</span>
        </div>
        <div className="max-h-[70vh] overflow-auto">
          <table className="w-full text-[12px]" data-testid="ledger-table">
            <thead className="sticky top-0 z-10 bg-card text-left text-[11px] uppercase tracking-wide text-muted">
              {table.getHeaderGroups().map((hg) => (
                <tr key={hg.id} className="border-b border-line">{hg.headers.map((h) => <th key={h.id} className="cursor-pointer select-none px-3 py-2 font-medium" onClick={h.column.getToggleSortingHandler()}>{flexRender(h.column.columnDef.header, h.getContext())}</th>)}</tr>
              ))}
            </thead>
            <tbody>
              {visible.slice(0, 400).map((r) => (
                <tr key={r.id} onClick={() => setSel(r.original)} data-testid="ledger-row" className={cn("cursor-pointer border-b border-line last:border-0 hover:bg-subtle", r.original.is_circular && "bg-stress/10/40")}>
                  {r.getVisibleCells().map((c) => <td key={c.id} className="whitespace-nowrap px-3 py-1.5">{flexRender(c.column.columnDef.cell, c.getContext())}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
          {visible.length > 400 ? <p className="px-3 py-2 text-[11px] text-muted">Showing first 400 rows; narrow with filters.</p> : null}
        </div>
      </Card>
      {result ? <PdfCard pdf={result.pdf_forensics} /> : null}
      {sel ? <Drawer id={id} txn={sel} onClose={() => setSel(null)} /> : null}
    </div>
  );
}

function PdfCard({ pdf }: { pdf: PdfForensics }) {
  const s = pdf.document_integrity_score;
  return (
    <Card data-testid="pdf-card" className="h-fit">
      <CardHeader><CardTitle>PDF tamper inspection</CardTitle><Badge tone={s >= 90 ? "ok" : s >= 60 ? "watch" : "stress"} className="num">{s}/100</Badge></CardHeader>
      <CardBody className="space-y-3 text-[12px]">
        <table className="w-full"><tbody>
          {Object.entries(pdf.metadata).map(([k, v]) => <tr key={k} className="border-b border-line last:border-0"><td className="py-1 text-muted">{k}</td><td className="num break-all py-1 text-right text-[11px]">{String(v ?? "—")}</td></tr>)}
          <tr><td className="py-1 text-muted">rows parsed</td><td className="num py-1 text-right">{pdf.pdf_rows}</td></tr>
        </tbody></table>
        {pdf.forensic_flags.length === 0 ? <p className="text-ok">No structural or content anomalies found.</p> : (
          <ul className="space-y-1.5" data-testid="pdf-flags">
            {pdf.forensic_flags.slice(0, 14).map((f, i) => (
              <li key={i} className="rounded border border-stress/30 bg-stress/10/50 px-2 py-1"><span className="font-medium text-stress">{f.kind}</span>{f.page ? <span className="num text-muted"> · p{f.page}</span> : null}<div className="text-[11.5px]">{f.detail}</div></li>
            ))}
          </ul>
        )}
      </CardBody>
    </Card>
  );
}

function Drawer({ id, txn, onClose }: { id: string; txn: Txn; onClose: () => void }) {
  const { data: ex } = useApi<TxnExplain>(() => api.explain(id, txn.txn_id), [id, txn.txn_id]);
  const [proof, setProof] = useState<Proof | null>(null);
  const [local, setLocal] = useState<{ leaf: string; root: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const verifyLeaf = async () => {
    setBusy(true);
    const p = await api.proof(id, txn.txn_id);
    const leaf = await leafHash(p.leaf_data);
    const root = await foldProof(leaf, p.proof);
    setProof(p); setLocal({ leaf, root, ok: leaf === p.leaf_hash && root === p.merkle_root }); setBusy(false);
  };
  const max = Math.max(0.01, ...(ex?.contributions ?? []).map((c) => Math.abs(c.contribution)));
  return (
    <Sheet open onOpenChange={(o) => { if (!o) onClose(); }} title="Forensic drawer" description={`${txn.txn_id} · ${txn.ts.slice(0, 16).replace("T", " ")}`}>
      <div className="space-y-4 text-[12.5px]" data-testid="forensic-drawer">
        <div>
          <div className="num text-[18px] font-semibold">{txn.type === "CREDIT" ? "+" : "−"}{inr(txn.amount)}</div>
          <div className="num break-all text-[11.5px] text-muted">{txn.narration}</div>
          <div className="mt-1 flex gap-1.5"><Badge tone={CATEGORY_TONE[txn.category]}>{CATEGORY_LABEL[txn.category]}</Badge><Badge className="num">{pct(txn.category_confidence, 1)} calibrated</Badge><Badge className="num">{txn.channel}</Badge></div>
        </div>
        <section>
          <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Class probabilities</h4>
          {(Object.entries(txn.category_probs) as [Category, number][]).sort((a, b) => b[1] - a[1]).map(([k, v]) => (
            <div key={k} className="grid grid-cols-[140px_1fr_48px] items-center gap-2 py-0.5"><span>{CATEGORY_LABEL[k]}</span><div className="h-2 rounded bg-subtle"><div className="h-full rounded bg-ink" style={{ width: `${v * 100}%` }} /></div><span className="num text-right">{pct(v, 1)}</span></div>
          ))}
        </section>
        <section>
          <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Feature attributions</h4>
          {!ex ? <p className="text-muted">Computing…</p> : (
            <div data-testid="attributions">
              {ex.contributions.map((c) => (
                <div key={c.feature} className="grid grid-cols-[190px_1fr_56px] items-center gap-2 py-0.5">
                  <span className="truncate" title={c.label}>{c.label}{c.value !== null ? <span className="num text-muted"> = {Number.isInteger(c.value) ? c.value : c.value.toFixed(2)}</span> : null}</span>
                  <div className="relative h-2 rounded bg-subtle"><div className={cn("absolute h-full rounded", c.contribution >= 0 ? "left-1/2 bg-ok" : "right-1/2 bg-stress-600")} style={{ width: `${(Math.abs(c.contribution) / max) * 50}%` }} /></div>
                  <span className="num text-right">{c.contribution >= 0 ? "+" : ""}{c.contribution.toFixed(2)}</span>
                </div>
              ))}
              <p className="mt-1 text-[11px] text-muted">{ex.method}. Toward: {CATEGORY_LABEL[ex.predicted]}.</p>
            </div>
          )}
        </section>
        <section>
          <h4 className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted">Matched GSTR-1 invoice</h4>
          {ex?.gst_invoice ? (
            <div className="num rounded border border-line p-2 text-[11.5px]" data-testid="matched-invoice">{ex.gst_invoice.inum} · {ex.gst_invoice.idt} · {inr(ex.gst_invoice.val)}<div className="text-muted">{ex.gst_invoice.buyer} · {ex.gst_invoice.ctin}</div></div>
          ) : <p className="text-muted">{txn.category === "OPERATING_REVENUE" ? "No GSTR-1 invoice matched (B2C or unreconciled)." : "Not a revenue credit."}</p>}
        </section>
        <section>
          <div className="mb-1.5 flex items-center justify-between"><h4 className="text-[11px] font-semibold uppercase tracking-wide text-muted">Merkle leaf proof</h4><Button size="sm" onClick={verifyLeaf} disabled={busy} data-testid="verify-leaf">{busy ? "Verifying…" : "Verify in browser"}</Button></div>
          {local && proof ? (
            <div className="space-y-1 text-[11px]" data-testid="leaf-result">
              <Badge tone={local.ok ? "ok" : "stress"}>{local.ok ? "Leaf included in signed root" : "Proof failed"}</Badge>
              <div className="num break-all text-muted">leaf {local.leaf}</div>
              <div className="num text-muted">{proof.proof.length} sibling hashes · index {proof.leaf_index}</div>
              <div className="num break-all text-muted">root {local.root}</div>
              <p className="text-muted">Recomputed with Web Crypto SHA-256 in this browser, independent of the server&apos;s own check.</p>
            </div>
          ) : null}
        </section>
      </div>
    </Sheet>
  );
}
