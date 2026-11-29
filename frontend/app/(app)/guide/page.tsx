import Link from "next/link";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { GLOSSARY } from "@/lib/glossary";

const FLOW = [
  ["Pick a borrower", "Run one of four demo MSMEs from Cases, or upload a bank statement (AA JSON / CSV / PDF) with GSTR-1, 3B and 2B."],
  ["Read the verdict", "Underwriting shows true revenue, DSCR, the 300-900 score with its reasons, and the early-warning band."],
  ["Stress it", "Drag the sliders: lose top buyers, delay receivables, raise rates. Watch the safe loan size move."],
  ["Check the evidence", "Forensic ledger shows every transaction's category and why; GST & network shows circular loops and unpaid invoices."],
  ["Hand it to the partner bank", "The credit memo summarizes everything; the Verifier proves nothing changed after underwriting."],
  ["Prefer typing?", "The Console runs the same workflow with commands like `run stressed`, `why`, `stress churn=40`."],
];

export default function GuidePage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-[20px] font-semibold">Guide for credit teams</h1>
        <p className="text-[12.5px] text-muted">How to use Countersign in five minutes, and what every number means.</p>
      </div>
      <Card>
        <CardHeader><CardTitle>Workflow</CardTitle><Link href="/console" className="text-[12px] underline">Open console</Link></CardHeader>
        <CardBody className="grid gap-3 md:grid-cols-3">
          {FLOW.map(([t, d], i) => (
            <div key={t} className="rounded-md border border-line p-3"><div className="num text-[11px] text-muted">{String(i + 1).padStart(2, "0")}</div><div className="font-medium">{t}</div><p className="mt-1 text-[12px] text-muted">{d}</p></div>
          ))}
        </CardBody>
      </Card>
      <Card>
        <CardHeader><CardTitle>Glossary</CardTitle><span className="text-[11px] text-muted">{GLOSSARY.length} terms</span></CardHeader>
        <div className="divide-y divide-line" data-testid="glossary">
          {GLOSSARY.map((g) => (
            <div key={g.key} className="grid gap-1 px-4 py-2.5 md:grid-cols-[220px_1fr_1fr] md:gap-4">
              <div className="font-medium">{g.term}</div><div className="text-[12.5px]">{g.plain}</div><div className="text-[12px] text-muted">{g.why}</div>
            </div>
          ))}
        </div>
      </Card>
    </div>
  );
}
