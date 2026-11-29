"use client";
// Turns each early-warning reason into something a credit analyst can act on: what was found, where it comes from
// (a fact read from the documents, a model estimate, or a policy rule), why it matters, the evidence, and the next check.
import Link from "next/link";
import type { ResultPayload } from "@/lib/types";
import { lakh, pct } from "@/lib/utils";

type Source = "Document fact" | "Forensic check" | "Model estimate" | "Policy rule";
interface Signal { title: string; value: string; source: Source; why: string; evidence: [string, string]; next: string }

export function signalsFor(id: string, r: ResultPayload): Signal[] {
  const m = r.metrics, rec = r.reconciliation;
  const base = `/cases/${id}`;
  const out: Signal[] = [];
  for (const reason of m.ews_reasons) {
    if (reason.startsWith("Bank statement PDF")) out.push({ title: "Statement PDF may have been edited", value: `Integrity ${m.document_integrity_score.toFixed(0)} / 100`, source: "Forensic check",
      why: "An edited statement can hide bounces or inflate balances; every other number depends on it.", evidence: ["PDF flags in the forensic ledger", `${base}/ledger`],
      next: "Get the statement again through Account Aggregator or directly from the bank and compare." });
    else if (reason.startsWith("NACH bounce cluster")) out.push({ title: "Repeated NACH bounces with thin debt cover", value: `${m.nach_bounces} bounces · DSCR ${m.adjusted_dscr.toFixed(2)}`, source: "Document fact",
      why: "Bounced auto-debits mean existing EMIs are already being missed.", evidence: ["Bounce days in the ledger", `${base}/ledger`],
      next: "Ask which lender each bounced mandate belongs to and pull the bureau report." });
    else if (reason.startsWith("NACH bounce in")) out.push({ title: "A NACH auto-debit bounced", value: `${m.nach_bounces} in the period`, source: "Document fact",
      why: "Even one bounce shows a month where cash ran short of commitments.", evidence: ["Ledger", `${base}/ledger`], next: "Check the date against the business's receivables cycle." });
    else if (reason.startsWith("More than 10% of credits")) out.push({ title: "Money is coming back in loops", value: `${pct(m.circular_credits_inr / Math.max(1, m.gross_credits_inr))} of credits (${lakh(m.circular_credits_inr)})`, source: "Model estimate",
      why: "Round-tripped money looks like turnover but is not revenue; it inflates the limit the file supports.", evidence: ["Loops on the counterparty graph", `${base}/network`],
      next: "Ask for invoices for the largest loop's counterparties; check they are not related parties." });
    else if (reason.startsWith("GSTR-3B ITC exceeds")) out.push({ title: "Input tax credit claimed exceeds what suppliers filed", value: `${rec.itc_mismatch_pct != null ? rec.itc_mismatch_pct.toFixed(0) : "–"}% over GSTR-2B`, source: "Document fact",
      why: "Credit claimed without matching supplier filings can mean fake purchase invoices.", evidence: ["ITC 3B vs 2B chart", `${base}/network`],
      next: "Request the supplier-wise 2B and ask about the largest unmatched months." });
    else if (reason.startsWith("Single buyer")) out.push({ title: "One buyer is most of the revenue", value: "Top buyer above 60%", source: "Document fact",
      why: "If that buyer leaves or delays, repayment capacity falls with it.", evidence: ["Counterparty graph", `${base}/network`],
      next: "Run the stress test with buyer churn and ask for the contract with that buyer." });
    else if (reason.startsWith("Credit readiness score")) out.push({ title: reason, value: `Score ${r.score} · P(stress 12m) ${pct(m.p_stress_12m)}`, source: "Model estimate",
      why: "The score summarises the factors in the attribution chart; it is decision support, not a decision.", evidence: ["Score attribution", `${base}`],
      next: "Read the three largest negative factors and verify each against the documents." });
    else out.push({ title: reason, value: "", source: "Policy rule", why: "Triggered by the early-warning policy.", evidence: ["Case", base], next: "Review the underlying documents." });
  }
  return out;
}

const TONE: Record<Source, string> = { "Document fact": "border-ink/40 text-ink", "Forensic check": "border-watch/50 text-watch", "Model estimate": "border-signal/60 text-signal", "Policy rule": "border-line text-muted" };

export function SignalList({ id, r }: { id: string; r: ResultPayload }) {
  const s = signalsFor(id, r);
  if (!s.length) return <p className="text-[12.5px] text-muted" data-testid="ews-reasons">No early-warning signals fired for this file.</p>;
  return (
    <ol className="space-y-3" data-testid="ews-reasons">
      {s.map((x) => (
        <li key={x.title} className="border border-line p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-ink">{x.title}</span>
            <span className={`hud border px-1.5 py-0.5 ${TONE[x.source]}`}>{x.source}</span>
          </div>
          {x.value ? <div className="num mt-1 text-[12.5px]">{x.value}</div> : null}
          <dl className="mt-2 grid grid-cols-[88px_1fr] gap-x-3 gap-y-1 text-[12px]">
            <dt className="text-muted">Why it matters</dt><dd>{x.why}</dd>
            <dt className="text-muted">Evidence</dt><dd><Link className="underline decoration-line underline-offset-2 hover:decoration-ink" href={x.evidence[1]}>{x.evidence[0]}</Link></dd>
            <dt className="text-muted">Check next</dt><dd>{x.next}</dd>
          </dl>
        </li>
      ))}
      <li className="text-[11.5px] text-muted">Document facts are read from the statement and returns. Forensic checks are rule-based tests of the PDF. Model estimates come from models measured only on synthetic data so far. Neither is a credit decision.</li>
    </ol>
  );
}
