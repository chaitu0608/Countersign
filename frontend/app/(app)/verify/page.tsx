"use client";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import type { CaseInfo, Passport, PassportData, VerifyResult } from "@/lib/types";
import { inr } from "@/lib/utils";

export default function VerifyPage() {
  const [cases, setCases] = useState<CaseInfo[]>([]);
  const [cid, setCid] = useState<string>("");
  const [passport, setPassport] = useState<Passport | null>(null);
  const [data, setData] = useState<PassportData | null>(null);
  const [result, setResult] = useState<VerifyResult | null>(null);
  const [tamper, setTamper] = useState<{ index: number; txn_id: string; before: number; after: number } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => { api.cases().then((c) => { const done = c.filter((x) => x.status === "COMPLETE"); setCases(done); if (done[0]) setCid(done[0].id); }); }, []);
  useEffect(() => {
    if (!cid) return;
    setResult(null); setTamper(null);
    Promise.all([api.passport(cid), api.passportData(cid)]).then(([p, d]) => { setPassport(p); setData(d); });
  }, [cid]);

  const run = async (d: PassportData) => {
    if (!passport) return;
    setBusy(true);
    setResult(await api.verify({ passport, transactions: d.transactions, gst_summaries: d.gst_summaries, metrics: d.metrics }));
    setBusy(false);
  };
  const simulate = async () => {
    if (!data) return;
    const index = Math.floor(data.transactions.length * 0.37);
    const t = data.transactions[index];
    const forged: PassportData = { ...data, transactions: data.transactions.map((x, i) => (i === index ? { ...x, balance: x.balance + 1 } : x)) };
    setTamper({ index, txn_id: t.txn_id, before: t.balance, after: t.balance + 1 });
    await run(forged);
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[20px] font-semibold">Co-lending passport verifier</h1>
          <p className="text-[12.5px] text-muted">Ed25519 signature over the Merkle root of every transaction and GST return. A partner bank can check that nothing changed after underwriting.</p>
        </div>
        <select value={cid} onChange={(e) => setCid(e.target.value)} className="h-8 rounded-md border border-line bg-card px-2 text-[12.5px]" aria-label="Case" data-testid="verify-case">
          {cases.map((c) => <option key={c.id} value={c.id}>{c.entity.name} · {c.id.slice(0, 8)}</option>)}
        </select>
      </div>
      {cases.length === 0 ? <p className="text-muted">No completed cases yet. Run a demo case first.</p> : null}
      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader><CardTitle>Signed passport (originator)</CardTitle>{passport ? <Badge className="num">{passport.algorithm} · {passport.hash}</Badge> : null}</CardHeader>
          <CardBody className="space-y-2 text-[12px]">
            {passport ? (
              <table className="w-full"><tbody>
                {[["Case", passport.payload.case_id], ["Merkle root", passport.payload.merkle_root], ["Metrics hash", passport.payload.underwriting_metrics_hash], ["Model version", passport.payload.model_version], ["Issued", passport.payload.timestamp], ["Leaves", String(passport.leaf_count)], ["Public key", passport.public_key], ["Signature", passport.signature]].map(([k, v]) => (
                  <tr key={k} className="border-b border-line last:border-0"><td className="w-28 py-1.5 align-top text-muted">{k}</td><td className="num break-all py-1.5 text-[11px]" data-testid={`passport-${k.replace(" ", "-").toLowerCase()}`}>{v}</td></tr>
                ))}
              </tbody></table>
            ) : <p className="text-muted">Loading…</p>}
          </CardBody>
        </Card>
        <Card>
          <CardHeader><CardTitle>Verification (partner bank)</CardTitle></CardHeader>
          <CardBody className="space-y-3 text-[12.5px]">
            <div className="flex flex-wrap gap-2">
              <Button variant="primary" onClick={() => { setTamper(null); if (data) run(data); }} disabled={!data || busy} data-testid="verify-original">Verify original data</Button>
              <Button variant="danger" onClick={simulate} disabled={!data || busy} data-testid="simulate-tamper">Simulate ₹1 balance tamper</Button>
            </div>
            {tamper ? <p className="num rounded border border-watch/40 bg-watch/10 px-2 py-1.5 text-[11.5px]">Changed {tamper.txn_id} (leaf {tamper.index}) balance {inr(tamper.before)} → {inr(tamper.after)}</p> : null}
            {result ? (
              <div className="space-y-2" data-testid="verify-result">
                <div className="text-[15px] font-semibold">{result.valid ? <span className="text-ok">Verified: data matches the signed passport</span> : <span className="text-stress">Rejected: data does not match the signed passport</span>}</div>
                <table className="w-full text-[12px]"><tbody>
                  <Check label="Ed25519 signature" ok={result.signature_valid} />
                  <Check label="Merkle root recomputed" ok={result.merkle_root_valid} />
                  <Check label="Underwriting metrics hash" ok={result.metrics_hash_valid} />
                </tbody></table>
                {result.tampered.length ? (
                  <div className="rounded border border-stress/40 bg-stress/10 p-2 text-[11.5px]" data-testid="tampered-leaf">
                    <div className="font-medium text-stress">Tampered leaf: {result.tampered[0].ref} (index {result.tampered[0].index})</div>
                    <div className="num break-all text-muted">expected {result.tampered[0].expected_hash}</div>
                    <div className="num break-all text-muted">actual&nbsp;&nbsp; {result.tampered[0].actual_hash}</div>
                  </div>
                ) : null}
                {result.recomputed_root ? <div className="num break-all text-[11px] text-muted">recomputed root {result.recomputed_root}</div> : null}
              </div>
            ) : <p className="text-muted">Run a verification to see the result.</p>}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}

function Check({ label, ok }: { label: string; ok: boolean | null }) {
  return <tr className="border-b border-line last:border-0"><td className="py-1 text-muted">{label}</td><td className="py-1 text-right">{ok === null ? <Badge>not checked</Badge> : ok ? <Badge tone="ok">valid</Badge> : <Badge tone="stress">invalid</Badge>}</td></tr>;
}
