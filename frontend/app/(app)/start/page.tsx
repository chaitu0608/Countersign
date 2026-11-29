import Link from "next/link";

// Onboarding: how a credit team uses Countersign end to end. Static content, so it works signed in or out.
const STEPS: { n: string; who: string; title: string; body: string; href: string; cta: string; good: string }[] = [
  { n: "01", who: "Anyone", title: "Get in", body: "Try the demo workspace (a private copy of four synthetic borrowers, kept 24 hours) or create your lender's own workspace. The person who creates a workspace is its admin.", href: "/login", cta: "Sign in or try the demo", good: "You see the Cases page with your name and role in the header." },
  { n: "02", who: "Admin", title: "Add your team", body: "Add each colleague as a maker (analyses and recommends) or a checker (confirms or returns). The same person can never do both on one file.", href: "/team", cta: "Open Team", good: "Your makers and checkers are listed with their roles." },
  { n: "03", who: "Maker", title: "Bring in a borrower", body: "Upload the bank statement (Account Aggregator JSON, CSV or PDF) and the three GST returns (GSTR-1, 3B, 2B). In the demo, the four files are already analysed.", href: "/cases", cta: "Open Cases", good: "The case shows Complete within a minute." },
  { n: "04", who: "Maker", title: "Read the file", body: "Underwriting tab: real revenue vs credits on the statement, adjusted DSCR, the 300–900 score with every point explained, and risk signals that say what to check next.", href: "/cases", cta: "Open a case", good: "You can say in one sentence why the score is what it is." },
  { n: "05", who: "Maker", title: "Check the evidence", body: "Forensic ledger: every transaction with its label and confidence, PDF edit checks, a proof that each line is in the sealed file. GST & network: tax returns against the bank, and money that went in loops.", href: "/cases", cta: "Open a case", good: "Each risk signal links to a line or a loop you can point at." },
  { n: "06", who: "Maker", title: "Recommend", body: "Agents & decision tab: recommend approve, decline or refer, with an amount and a reason. Stress-test first if the buyer base is concentrated.", href: "/cases", cta: "Open a case", good: "Status shows Pending checker." },
  { n: "07", who: "Checker", title: "Confirm or return", body: "A different person signs in as checker and confirms or returns it with a reason. In the demo, use Act as checker in the header.", href: "/cases", cta: "Open a case", good: "Status shows Approved, Declined, Referred or Returned, with both names." },
  { n: "08", who: "Partner bank", title: "Verify the sealed file", body: "The verifier re-computes the file's fingerprint and checks the signature. Simulate a one-rupee change to see it rejected, with the changed transaction named.", href: "/verify", cta: "Open Verifier", good: "Verified for the file as sent; Rejected after any change." },
  { n: "09", who: "Credit head", title: "Watch the book", body: "Portfolio: every borrower by risk band each morning. Audit: every action in a hash-chained log that shows if anything was altered.", href: "/portfolio", cta: "Open Portfolio", good: "The chain shows intact; high-stress borrowers are at the top." },
];

export default function StartPage() {
  return (
    <div className="mx-auto max-w-[980px] space-y-6" data-testid="start-guide">
      <div>
        <p className="hud text-muted">Start here</p>
        <h1 className="mt-2 text-[28px] font-medium tracking-tight">Using Countersign, end to end</h1>
        <p className="mt-2 max-w-[70ch] text-[14px] text-muted">Nine steps from a borrower&apos;s files to a decision your partner bank can verify. Each step names who does it and what you should see when it worked. Everything in the demo is synthetic.</p>
      </div>
      <ol className="border-t border-line">
        {STEPS.map((s) => (
          <li key={s.n} className="grid gap-3 border-b border-line py-5 sm:grid-cols-[56px_minmax(0,1fr)_200px]">
            <span className="num text-[13px] text-signal">{s.n}</span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-baseline gap-3"><h2 className="text-[17px] font-medium">{s.title}</h2><span className="hud text-muted">{s.who}</span></div>
              <p className="mt-1 text-[14px] leading-relaxed">{s.body}</p>
              <p className="mt-2 text-[12.5px] text-muted"><span className="hud mr-2 text-ink">Done when</span>{s.good}</p>
            </div>
            <div className="sm:text-right"><Link href={s.href} className="inline-flex h-9 items-center border border-ink/40 px-3 font-mono text-[11px] uppercase tracking-[0.12em] hover:border-ink">{s.cta}</Link></div>
          </li>
        ))}
      </ol>
      <div className="border border-line p-4 text-[13.5px]">
        <p className="hud text-ink">From a terminal</p>
        <p className="mt-2 text-muted">On your own machine: <span className="num text-ink">scripts/countersign setup</span>, then <span className="num text-ink">scripts/countersign start</span>, then <span className="num text-ink">scripts/countersign analyze &lt;folder&gt;</span> prints the score, revenue split and risk signals for a borrower folder.</p>
      </div>
    </div>
  );
}
