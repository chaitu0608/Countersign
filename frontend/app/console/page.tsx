"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, type KeyboardEvent } from "react";
import { API_BASE, api } from "@/lib/api";
import { GLOSSARY } from "@/lib/glossary";
import type { CaseInfo } from "@/lib/types";
import { inr, lakh, pct } from "@/lib/utils";

type Kind = "in" | "out" | "ok" | "err" | "dim" | "head";
interface Line { kind: Kind; text: string }

const SHORT: Record<string, string> = {
  healthy: "healthy_precision_components", kirana: "commingled_kirana_distributor",
  textile: "circular_trading_textile", stressed: "invisible_leverage_stressed",
};
const HELP: [string, string][] = [
  ["run <healthy|kirana|textile|stressed>", "analyze a demo borrower through the live pipeline"],
  ["cases", "list analyzed cases"],
  ["use <case-id-prefix>", "select a case (latest is selected automatically)"],
  ["summary", "headline numbers: revenue, DSCR, score, integrity, band"],
  ["why", "top score drivers in points (SHAP)"],
  ["stress churn=40 delay=30 bps=200", "Monte Carlo stress test with your shocks"],
  ["gst", "GST vs bank triangulation and 45-day receivables"],
  ["loops", "circular trading loops found"],
  ["flags", "PDF tamper findings and anomalous days"],
  ["explain <txn_id>", "why one transaction got its category"],
  ["verify", "verify the signed passport"],
  ["tamper", "change one balance by Rs 1 and show the seal breaking"],
  ["memo", "co-lending credit memo (CAM + KFS)"],
  ["agents", "the analysis agents that ran on this case, with timings"],
  ["decide <maker|checker> <name> <action> [amount] [reason…]", "record a credit decision (actions: approve, decline, refer, confirm, return)"],
  ["portfolio", "all borrowers, riskiest first"],
  ["audit", "audit log and hash-chain status"],
  ["models", "measured model accuracy"],
  ["readiness", "what is missing before production"],
  ["define <term>", "plain-English meaning, e.g. define dscr (try: define list)"],
  ["open <dashboard|ledger|network|verify|models|readiness|guide>", "jump to a page"],
  ["clear", "clear the screen"],
];

function kv(rows: [string, string][]): string[] {
  const w = Math.max(...rows.map((r) => r[0].length));
  return rows.map(([k, v]) => `  ${k.padEnd(w)}  ${v}`);
}

export default function ConsolePage() {
  const router = useRouter();
  const [lines, setLines] = useState<Line[]>([
    { kind: "head", text: "KhataSense credit console · every answer comes from the live API · synthetic data" },
    { kind: "dim", text: "Type `help` for commands. Try: run stressed  →  summary  →  why  →  stress churn=50 delay=45 bps=300  →  tamper" },
  ]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [caseId, setCaseId] = useState<string | null>(null);
  const [hist, setHist] = useState<string[]>([]);
  const [hi, setHi] = useState(-1);
  const end = useRef<HTMLDivElement>(null);
  const box = useRef<HTMLInputElement>(null);

  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [lines]);
  useEffect(() => {
    api.cases().then((cs) => { const c = cs.find((x) => x.status === "COMPLETE"); if (c) setCaseId(c.id); }).catch(() => undefined);
  }, []);

  const out = (kind: Kind, ...t: string[]) => setLines((l) => [...l, ...t.map((text) => ({ kind, text }))]);
  const need = (): string => { if (!caseId) throw new Error("No case selected. Run `run stressed` first, or `cases` then `use <id>`."); return caseId; };

  const exec = async (raw: string) => {
    const [cmd, ...args] = raw.trim().split(/\s+/);
    const a = args.join(" ");
    switch ((cmd ?? "").toLowerCase()) {
      case "": return;
      case "help": out("out", ...HELP.map(([c, d]) => `  ${c.padEnd(52)} ${d}`)); return;
      case "clear": setLines([]); return;
      case "run": {
        const key = SHORT[args[0] ?? ""] ?? args[0];
        if (!key) { out("err", "usage: run <healthy|kirana|textile|stressed>"); return; }
        const r = await api.createDemo(key);
        out("dim", `case ${r.id.slice(0, 8)} queued (${r.execution})`);
        let last = "";
        for (;;) {
          const c: CaseInfo = await api.case(r.id);
          const msg = `  ${String(c.progress).padStart(3)}%  ${c.stage}`;
          if (msg !== last) { out("dim", msg); last = msg; }
          if (c.status === "COMPLETE") { setCaseId(r.id); out("ok", `done: ${c.entity.name} · score ${c.summary?.credit_score} · ${c.summary?.ews_band}`, "  next: summary · why · stress · gst · loops · tamper"); return; }
          if (c.status === "FAILED") { out("err", `failed: ${c.error}`); return; }
          await new Promise((res) => setTimeout(res, 700));
        }
      }
      case "cases": {
        const cs = await api.cases();
        if (!cs.length) { out("dim", "no cases yet: run healthy"); return; }
        out("out", ...cs.slice(0, 15).map((c) => `  ${c.id.slice(0, 8)}  ${c.entity.name.padEnd(40).slice(0, 40)} ${c.status.padEnd(9)} ${c.summary ? `${c.summary.credit_score} ${c.summary.ews_band}` : ""}${c.id === caseId ? "  ← selected" : ""}`));
        return;
      }
      case "use": {
        const cs = await api.cases();
        const c = cs.find((x) => x.id.startsWith(args[0] ?? "~"));
        if (!c) { out("err", "no case with that id prefix (see `cases`)"); return; }
        setCaseId(c.id); out("ok", `selected ${c.entity.name} (${c.id.slice(0, 8)})`); return;
      }
      case "summary": {
        const id = need();
        const [c, r] = await Promise.all([api.case(id), api.result(id)]);
        const m = r.metrics;
        out("head", `${c.entity.name} · ${c.entity.sector} · ${c.entity.city} · GSTIN ${c.entity.gstin}`);
        out("out", ...kv([
          ["True operating revenue", `${lakh(m.true_operating_revenue_inr)} (${lakh(m.true_operating_revenue_monthly_inr)}/month)`],
          ["Gross credits / net credit turnover", `${lakh(m.gross_credits_inr)} / ${lakh(m.net_credit_turnover_inr)}`],
          ["Circular credits removed", lakh(m.circular_credits_inr)],
          ["Adjusted DSCR", m.adjusted_dscr.toFixed(2)],
          ["EMIs detected", `${inr(m.detected_emi_monthly_inr)}/month · NACH bounces ${m.nach_bounces}`],
          [m.abb_inr < 0 ? "Average overdraft" : "Average bank balance", lakh(Math.abs(m.abb_inr))],
          ["Document integrity", `${m.document_integrity_score}/100`],
          ["Credit readiness score", `${r.score} · ${r.ews_band} · P(stress 12m) ${pct(m.p_stress_12m)}`],
        ]));
        out(r.ews_band === "STABLE" ? "ok" : "err", ...m.ews_reasons.map((x) => `  • ${x}`));
        return;
      }
      case "why": {
        const r = await api.result(need());
        const at = [...r.shap.attributions].sort((x, y) => Math.abs(y.points) - Math.abs(x.points)).slice(0, 8);
        out("out", `  base ${r.shap.base_points.toFixed(0)} points`, ...at.map((x) => `  ${(x.points >= 0 ? "+" : "") + x.points.toFixed(1).padStart(6)}  ${x.label} (${x.value.toFixed(2)})`), `  = ${r.score}  (points add up exactly)`);
        return;
      }
      case "stress": {
        const id = need();
        const p = Object.fromEntries(args.map((x) => x.split("=")).filter((x) => x.length === 2).map(([k, v]) => [k, Number(v)]));
        const s = await api.stress(id, { buyer_churn_pct: p.churn ?? 0, receivable_delay_days: p.delay ?? 0, rate_shock_bps: p.bps ?? 0 });
        out("out", `  ${s.n_paths.toLocaleString("en-IN")} paths · churn ${s.inputs.buyer_churn_pct}% · delay ${s.inputs.receivable_delay_days}d · +${s.inputs.rate_shock_bps}bps · loan ${inr(s.inputs.proposed_loan_inr)} at ${pct(s.inputs.stressed_rate, 2)}`,
          ...kv([["Stressed DSCR P10 / P50 / P90", `${s.stressed_dscr_p10} / ${s.stressed_dscr_p50} / ${s.stressed_dscr_p90}`], ["P(DSCR < 1)", pct(s.prob_dscr_below_1)], ["Cash-breach probability", pct(s.cash_breach_probability)], ["Safe sanction limit", inr(s.safe_sanction_limit_inr)]]));
        out(s.collateral_free_tier ? "ok" : "err", s.collateral_free_tier ? "  within the Rs 20 lakh collateral-free MSE tier" : s.safe_sanction_limit_inr > 0 ? "  above the collateral-free tier" : "  no loan size stays safe under these shocks");
        return;
      }
      case "gst": {
        const g = (await api.result(need())).reconciliation;
        out("out", ...kv([["GST-to-bank ratio", String(g.gst_bank_reconciliation_ratio ?? "—")], ["Invoice match (due > 45 days)", pct(g.invoice_match_rate)], ["ITC claimed 3B vs available 2B", `${g.itc_mismatch_pct ?? "—"}%`], ["Filing discipline", `${g.filing_discipline_score}/100`], ["Receivables > 45 days", inr(g.receivables_gt_45d_inr)], ["Open invoices", String(g.open_invoices.length)]]));
        return;
      }
      case "loops": {
        const n = await api.network(need());
        if (!n.cycle_count) { out("ok", "  no circular trading loops found"); return; }
        out("err", `  ${n.cycle_count} circular loops`);
        out("out", ...n.cycles.slice(0, 8).map((c) => `  ${c.kind.padEnd(8)} ${lakh(c.total_inr).padStart(12)}  ${c.occurrences}x  fastest ${Math.min(...c.legs.map((l) => l.hours))}h  ${c.path.join(" → ")}`));
        return;
      }
      case "flags": {
        const r = await api.result(need());
        const f = r.pdf_forensics.forensic_flags;
        out(f.length ? "err" : "ok", `  PDF integrity ${r.pdf_forensics.document_integrity_score}/100 · ${f.length} findings`);
        out("out", ...f.slice(0, 8).map((x) => `  ${x.kind.padEnd(22)} ${x.detail}`));
        out("out", `  anomalous days: ${r.anomalies.flagged_days.slice(0, 6).map((d) => `${d.date} ${d.reasons.join("+")}`).join(" · ") || "none"}`);
        return;
      }
      case "explain": {
        if (!args[0]) { out("err", "usage: explain <txn_id>  (copy one from the Forensic ledger)"); return; }
        const e = await api.explain(need(), args[0]);
        out("out", `  ${e.predicted} · ${pct(e.probability, 1)}`, ...e.contributions.map((c) => `  ${(c.contribution >= 0 ? "+" : "") + c.contribution.toFixed(2).padStart(6)}  ${c.label}${c.value !== null ? ` = ${c.value}` : ""}`));
        if (e.gst_invoice) out("ok", `  matched GSTR-1 invoice ${e.gst_invoice.inum} · ${inr(e.gst_invoice.val)} · ${e.gst_invoice.buyer}`);
        return;
      }
      case "verify":
      case "tamper": {
        const id = need();
        const [p, d] = await Promise.all([api.passport(id), api.passportData(id)]);
        let data = d;
        if (cmd === "tamper") {
          const i = Math.floor(d.transactions.length / 2);
          data = { ...d, transactions: d.transactions.map((t, j) => (j === i ? { ...t, balance: t.balance + 1 } : t)) };
          out("dim", `  changing ${d.transactions[i].txn_id} balance ${inr(d.transactions[i].balance)} → ${inr(d.transactions[i].balance + 1)}`);
        }
        const v = await api.verify({ passport: p, transactions: data.transactions, gst_summaries: data.gst_summaries, metrics: data.metrics });
        out(v.valid ? "ok" : "err", v.valid ? `  VERIFIED · ${p.leaf_count} leaves · root ${p.payload.merkle_root.slice(0, 16)}…` : `  REJECTED · tampered leaf ${v.tampered[0]?.ref ?? "?"} (index ${v.tampered[0]?.index ?? "?"})`);
        out("out", `  signature ${v.signature_valid ? "valid" : "INVALID"} · merkle root ${v.merkle_root_valid ? "valid" : "INVALID"} · metrics ${v.metrics_hash_valid ? "valid" : "INVALID"}`);
        return;
      }
      case "memo": out("out", ...(await api.memoMarkdown(need())).split("\n")); return;
      case "models": {
        const b = await api.benchmarks();
        out("out", ...kv([["Categorizer Macro-F1 (held-out)", String(b.categorizer.test.macro_f1)], ["Circular-transfer recall", String(b.categorizer.test.per_class_recall.CIRCULAR_SELF_TRANSFER)], ["Score grouped-CV ROC-AUC", String(b.score_model.groupcv_entity_roc_auc)], ["Forecast P10-P90 coverage", String(b.forecaster.p10_p90_coverage)], ["Benchmark gate", b.gate.passed ? "passed" : "failed"]]), "  data is synthetic: see `readiness`");
        return;
      }
      case "readiness": {
        const r = await api.readiness();
        out("head", `  ${r.verdict}  (${r.counts.READY} ready · ${r.counts.PARTIAL} partial · ${r.counts.MISSING} missing)`);
        out("out", ...r.items.map((i) => `  [${i.status.padEnd(7)}] ${i.area.padEnd(10)} ${i.item}`));
        return;
      }
      case "define": {
        const q = a.toLowerCase();
        if (!q || q === "list") { out("out", `  ${GLOSSARY.map((t) => t.key).join(" · ")}`); return; }
        const t = GLOSSARY.find((x) => x.key === q || x.term.toLowerCase().includes(q));
        if (!t) { out("err", "  unknown term; try `define list`"); return; }
        out("head", `  ${t.term}`); out("out", `  ${t.plain}`, `  Why it matters: ${t.why}`); return;
      }
      case "open": {
        const id = caseId;
        const map: Record<string, string> = { dashboard: id ? `/cases/${id}` : "/cases", ledger: id ? `/cases/${id}/ledger` : "/cases", network: id ? `/cases/${id}/network` : "/cases", verify: "/verify", models: "/models", readiness: "/readiness", guide: "/guide", cases: "/cases" };
        const to = map[args[0] ?? ""];
        if (!to) { out("err", "usage: open <dashboard|ledger|network|verify|models|readiness|guide>"); return; }
        router.push(to); return;
      }
      case "agents": {
        const t = await api.trajectory(need());
        out("out", ...t.steps.map((x, i) => `  ${String(i + 1).padStart(2)}. ${x.agent.padEnd(16)} ${x.duration_ms.toFixed(0).padStart(6)} ms  ${Object.entries(x.output).map(([k, v]) => `${k}=${typeof v === "object" && v !== null ? JSON.stringify(v) : String(v)}`).join(" ").slice(0, 110)}`), `  total ${(t.total_ms / 1000).toFixed(2)} s · ${t.agents} agents`);
        return;
      }
      case "decide": {
        const [who, name, verb, amt, ...why] = args;
        const role = (who ?? "").toUpperCase();
        const map: Record<string, string> = { approve: "RECOMMEND_APPROVE", decline: "RECOMMEND_DECLINE", refer: "REFER", confirm: "APPROVE", return: "REJECT_RECOMMENDATION" };
        const action = map[(verb ?? "").toLowerCase()];
        if ((role !== "MAKER" && role !== "CHECKER") || !name || !action) { out("err", "usage: decide maker Asha approve 1500000 strong cash flow  ·  decide checker Ravi confirm"); return; }
        const amount = Number(amt);
        const reason = (Number.isFinite(amount) ? why : [amt, ...why]).filter(Boolean).join(" ");
        const body = { actor: name, role: role as "MAKER" | "CHECKER", action, amount_inr: Number.isFinite(amount) && amount > 0 ? amount : undefined, reason };
        const chk = await api.checkDecision(need(), body);
        if (!chk.allowed) { out("err", `  ${chk.error}`); return; }
        const r = await api.decide(need(), body);
        out("ok", `  ${r.state.status}${r.state.maker ? ` · maker ${r.state.maker}` : ""}${r.state.checker ? ` · checker ${r.state.checker}` : ""}${r.state.amount_inr ? ` · ${inr(r.state.amount_inr)}` : ""}`);
        return;
      }
      case "portfolio": {
        const p = await api.portfolio();
        out("head", `  ${p.count} borrowers · ${p.bands.HIGH_STRESS} high stress · ${p.bands.WATCHLIST} watchlist · exposure not stable ${lakh(p.exposure_at_risk_inr)} of ${lakh(p.requested_exposure_inr)}`);
        out("out", ...p.borrowers.slice(0, 15).map((b) => `  ${b.case_id.slice(0, 8)}  ${b.ews_band.padEnd(11)} ${String(b.score).padStart(3)}  DSCR ${b.adjusted_dscr.toFixed(2).padStart(6)}  ${b.name.slice(0, 34).padEnd(34)} ${b.decision.toLowerCase()}`));
        return;
      }
      case "audit": {
        const a = await api.audit();
        out(a.chain.valid ? "ok" : "err", `  chain ${a.chain.valid ? "intact" : `BROKEN at #${a.chain.broken_at_seq}`} · ${a.chain.events} events`);
        out("out", ...a.events.slice(0, 12).map((e) => `  #${String(e.seq).padStart(3)} ${e.created_at.slice(11, 19)} ${e.actor.padEnd(10)} ${e.action.toLowerCase().padEnd(22)} ${e.hash.slice(0, 10)}`));
        return;
      }
      default: out("err", `unknown command: ${cmd} (type help)`);
    }
  };

  const submit = async () => {
    const raw = input;
    setInput(""); setHi(-1);
    if (!raw.trim()) return;
    setHist((h) => [raw, ...h].slice(0, 50));
    out("in", raw);
    setBusy(true);
    try { await exec(raw); } catch (e) { out("err", e instanceof Error ? e.message : String(e)); } finally { setBusy(false); box.current?.focus(); }
  };
  const onKey = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") { e.preventDefault(); void submit(); }
    else if (e.key === "ArrowUp") { e.preventDefault(); const n = Math.min(hist.length - 1, hi + 1); if (n >= 0) { setHi(n); setInput(hist[n]); } }
    else if (e.key === "ArrowDown") { e.preventDefault(); const n = hi - 1; setHi(n); setInput(n >= 0 ? hist[n] : ""); }
    else if (e.key === "Tab") {
      e.preventDefault();
      const names = HELP.map(([c]) => c.split(" ")[0]);
      const m = names.find((n) => n.startsWith(input.trim()));
      if (m) setInput(`${m} `);
    }
  };
  const color: Record<Kind, string> = { in: "text-white", out: "text-zinc-300", ok: "text-emerald-400", err: "text-red-400", dim: "text-zinc-500", head: "text-sky-300" };

  return (
    <div className="space-y-3">
      <div className="flex items-end justify-between">
        <div>
          <h1 className="text-[20px] font-semibold">Credit console</h1>
          <p className="text-[12.5px] text-muted">Run the whole underwriting workflow by typing. Selected case: <span className="num">{caseId ? caseId.slice(0, 8) : "none"}</span> · API <span className="num">{API_BASE}</span></p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {["run stressed", "summary", "why", "agents", "stress churn=50 delay=45 bps=300", "loops", "tamper", "portfolio", "readiness"].map((c) => (
            <button key={c} onClick={() => { setInput(c); box.current?.focus(); }} className="num rounded border border-line bg-card px-2 py-1 text-[11px] hover:bg-subtle">{c}</button>
          ))}
        </div>
      </div>
      <div className="h-[68vh] overflow-y-auto rounded-md border border-zinc-800 bg-[#0B0B0D] p-4 font-mono text-[12.5px] leading-[1.55]" onClick={() => box.current?.focus()} data-testid="console">
        {lines.map((l, i) => (
          <div key={i} className={`whitespace-pre-wrap ${color[l.kind]}`}>{l.kind === "in" ? <><span className="text-emerald-400">khatasense ❯ </span>{l.text}</> : l.text}</div>
        ))}
        <div className="flex items-center">
          <span className="text-emerald-400">khatasense ❯&nbsp;</span>
          <input ref={box} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={onKey} disabled={busy} autoFocus spellCheck={false}
            className="flex-1 bg-transparent text-white caret-emerald-400 outline-none disabled:opacity-60" aria-label="Console command" data-testid="console-input" />
          {busy ? <span className="text-zinc-500">running…</span> : null}
        </div>
        <div ref={end} />
      </div>
      <p className="text-[11px] text-muted">↑/↓ history · Tab completes commands · every number comes from the backend, nothing is computed in the browser.</p>
    </div>
  );
}
