"use client";
import { useEffect, useState } from "react";
import { CaseShell } from "@/components/case-shell";
import { Badge, type BadgeTone } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { useApi } from "@/components/use-api";
import { api } from "@/lib/api";
import type { DecisionsResp } from "@/lib/types";
import { inr } from "@/lib/utils";

export default function DecisionPage({ params }: { params: { id: string } }) {
  return <CaseShell id={params.id}>{() => <View id={params.id} />}</CaseShell>;
}

const STATUS_TONE: Record<string, BadgeTone> = { APPROVED: "ok", DECLINED: "stress", REFERRED: "watch", PENDING_CHECKER: "watch", RETURNED_TO_MAKER: "watch", NO_DECISION: "neutral" };

function fmtOut(v: unknown): string {
  if (v === null || v === undefined) return "—";
  if (typeof v === "number") return Math.abs(v) >= 1000 ? inr(v) : String(Math.round(v * 1000) / 1000);
  if (typeof v === "object") return Object.entries(v as Record<string, number>).map(([k, n]) => `${k.replaceAll("_", " ").toLowerCase()} ${n}`).join(" · ");
  return String(v);
}

function View({ id }: { id: string }) {
  const { data: tr } = useApi(() => api.trajectory(id), [id]);
  const { data: res } = useApi(() => api.result(id), [id]);
  const [d, setD] = useState<DecisionsResp | null>(null);
  const [amount, setAmount] = useState<number>(0);
  const [reason, setReason] = useState("");
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => { api.decisions(id).then(setD).catch((e: unknown) => setErr(String(e))); }, [id]);
  useEffect(() => { if (res && amount === 0) setAmount(Math.round(Math.min(res.stress_baseline.safe_sanction_limit_inr || 0, 2_000_000))); }, [res, amount]);

  const act = async (action: string) => {
    setErr(null);
    const body = { action, amount_inr: amount > 0 ? amount : undefined, reason };
    try {
      const chk = await api.checkDecision(id, body);
      if (!chk.allowed) { setErr(chk.error); return; }
      setD(await api.decide(id, body)); setReason("");
    }
    catch (e) { const m = e instanceof Error ? e.message : String(e); const j = m.match(/"detail":"([^"]+)"/); setErr(j ? j[1] : m); }
  };
  const maxMs = Math.max(1, ...(tr?.steps ?? []).map((s) => s.duration_ms));
  const st = d?.state;
  return (
    <div className="grid gap-4 xl:grid-cols-[1.25fr_1fr]">
      <Card>
        <CardHeader><CardTitle>Agent trajectory</CardTitle><span className="num text-[11px] text-muted">{tr ? `${tr.agents} agents · ${(tr.total_ms / 1000).toFixed(2)} s` : ""}</span></CardHeader>
        <CardBody className="space-y-0" data-testid="trajectory">
          {(tr?.steps ?? []).map((s, i) => (
            <div key={s.agent} className="relative grid grid-cols-[22px_1fr] gap-3 pb-4 last:pb-0">
              <div className="flex flex-col items-center"><div className="num flex h-5 w-5 items-center justify-center rounded-full bg-ink text-[10px] text-canvas">{i + 1}</div>{i < (tr?.steps.length ?? 0) - 1 ? <div className="w-px flex-1 bg-line" /> : null}</div>
              <div>
                <div className="flex items-center justify-between gap-2"><span className="font-medium">{s.agent}</span><span className="num text-[11px] text-muted">{s.duration_ms.toFixed(0)} ms</span></div>
                <div className="text-[11.5px] text-muted">{s.role}</div>
                <div className="mt-1 h-1 rounded bg-subtle"><div className="h-full rounded bg-ink" style={{ width: `${Math.max(2, (s.duration_ms / maxMs) * 100)}%` }} /></div>
                <div className="num mt-1 flex flex-wrap gap-x-3 text-[11px]">{Object.entries(s.output).map(([k, v]) => <span key={k}><span className="text-muted">{k.replaceAll("_", " ")}</span> {fmtOut(v)}</span>)}</div>
              </div>
            </div>
          ))}
          {tr && tr.steps.length === 0 ? <p className="text-muted">This case was analyzed before agent tracing existed. Re-run it to see the trajectory.</p> : null}
          <p className="pt-2 text-[11px] text-muted">Each agent is a step of the real pipeline; times and outputs are recorded live when the case runs.</p>
        </CardBody>
      </Card>

      <div className="space-y-4">
        <Card>
          <CardHeader><CardTitle>Credit decision · maker / checker</CardTitle>{st ? <Badge tone={STATUS_TONE[st.status] ?? "neutral"} data-testid="decision-status">{st.status.replaceAll("_", " ")}</Badge> : null}</CardHeader>
          <CardBody className="space-y-3 text-[12.5px]">
            {st && st.status !== "NO_DECISION" ? (
              <div className="rounded border border-line p-2 text-[12px]">
                {st.recommendation ? <div>Recommendation: <b>{st.recommendation.replaceAll("_", " ").toLowerCase()}</b> by {st.maker}</div> : null}
                {st.checker ? <div>Checked by {st.checker}{st.maker ? ` (made by ${st.maker})` : ""}</div> : null}
                {st.amount_inr ? <div className="num">Amount {inr(st.amount_inr)}</div> : null}
                {st.reason ? <div className="text-muted">“{st.reason}”</div> : null}
              </div>
            ) : null}
            {d?.you ? <p className="text-[11.5px] text-muted" data-testid="you">Signed in as <b className="text-ink">{d.you.name}</b> ({d.you.role.toLowerCase()})</p> : null}
            <div>
              <label className="mb-1 block text-[11.5px] text-muted" htmlFor="amt">Amount (₹)</label>
              <input id="amt" type="number" value={amount} onChange={(e) => setAmount(Number(e.target.value))} aria-label="Amount" className="num h-8 w-full rounded-md border border-line px-2 outline-none focus:border-ink" />
            </div>
            <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Reason (required to decline, refer or return)" aria-label="Reason" className="h-16 w-full rounded-md border border-line p-2 outline-none focus:border-ink" data-testid="reason" />
            {res ? <p className="text-[11.5px] text-muted">Stress-tested safe limit <span className="num">{inr(res.stress_baseline.safe_sanction_limit_inr)}</span> · band {res.ews_band.replace("_", " ")} · score <span className="num">{res.score}</span></p> : null}
            <div className="flex flex-wrap gap-2">
              <span className="w-full text-[11px] uppercase tracking-wide text-muted">Maker</span>
              <Button size="sm" disabled={!d?.you?.can_make} onClick={() => act("RECOMMEND_APPROVE")} data-testid="rec-approve">Recommend approve</Button>
              <Button size="sm" variant="danger" disabled={!d?.you?.can_make} onClick={() => act("RECOMMEND_DECLINE")}>Recommend decline</Button>
              <Button size="sm" disabled={!d?.you?.can_make} onClick={() => act("REFER")}>Refer to committee</Button>
              <span className="w-full pt-1 text-[11px] uppercase tracking-wide text-muted">Checker (must be a different person)</span>
              <Button size="sm" variant="primary" disabled={!d?.you?.can_check} onClick={() => act("APPROVE")} data-testid="checker-approve">Confirm recommendation</Button>
              <Button size="sm" disabled={!d?.you?.can_check} onClick={() => act("REJECT_RECOMMENDATION")}>Return to maker</Button>
            </div>
            {err ? <p className="rounded border border-stress/40 bg-stress/10 px-2 py-1 text-stress" data-testid="decision-error">{err}</p> : null}
          </CardBody>
        </Card>
        <Card>
          <CardHeader><CardTitle>Case audit log</CardTitle><span className="num text-[11px] text-muted">{d?.events.length ?? 0} events</span></CardHeader>
          <CardBody className="max-h-[300px] space-y-1.5 overflow-auto text-[11.5px]" data-testid="case-audit">
            {(d?.events ?? []).map((e) => (
              <div key={e.seq} className="border-b border-line pb-1 last:border-0">
                <div className="flex justify-between"><span><b>{e.action.replaceAll("_", " ").toLowerCase()}</b> · {e.actor} ({e.role.toLowerCase()})</span><span className="num text-muted">#{e.seq}</span></div>
                <div className="num text-muted">{e.created_at.slice(0, 19).replace("T", " ")} · hash {e.hash.slice(0, 12)}… ← {e.prev_hash.slice(0, 8)}…</div>
              </div>
            ))}
          </CardBody>
        </Card>
      </div>
    </div>
  );
}
