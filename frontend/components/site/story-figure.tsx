"use client";
// Plain, readable figures for the landing page. Each scene answers one question a credit head asks, using the demo
// file's own numbers, with a one-line "what you are seeing" caption. Replaces the abstract point cloud.
import type { Category, Showcase, ShowcaseFile } from "@/lib/types";
import { lakh } from "@/lib/utils";

const INK = "#ECE6D8", MUTE = "#8A8478", LINE = "#26231F", SIGNAL = "#86B6F0", DIM = "#3A362F";
type Focus = NonNullable<Showcase["focus"]>;

function Bar({ label, value, max, color, note }: { label: string; value: number; max: number; color: string; note?: string }) {
  return (
    <div className="grid items-center gap-3" style={{ gridTemplateColumns: "150px 1fr 96px" }}>
      <span className="hud text-mute">{label}</span>
      <span className="relative block h-7" style={{ background: "rgba(236,230,216,0.04)" }}>
        <span className="absolute inset-y-0 left-0 block transition-all duration-700" style={{ width: `${Math.max(1, (value / max) * 100)}%`, background: color }} />
        {note ? <span className="hud absolute inset-y-0 left-2 flex items-center" style={{ color: "#0A0908" }}>{note}</span> : null}
      </span>
      <span className="hud text-right text-ink tabular-nums">{lakh(value)}</span>
    </div>
  );
}

function MonthlyCredits({ focus }: { focus: Focus }) {
  // credits as the statement shows them, month by month (revenue and circular inflows together, as a reader would see them)
  const by = new Map<string, number>();
  for (const [ts, amt, cat] of focus.points) if (cat === "OPERATING_REVENUE" || cat === "CIRCULAR_SELF_TRANSFER") by.set(ts.slice(0, 7), (by.get(ts.slice(0, 7)) ?? 0) + amt);
  const months = Array.from(by.entries()).sort(([a], [b]) => a.localeCompare(b));
  const max = Math.max(1, ...months.map(([, v]) => v));
  const H = 150;
  return (
    <div className="mt-8">
      <p className="hud text-mute">Credits per month, as the statement shows them</p>
      <div className="mt-3 flex items-end gap-3" style={{ height: H + 40 }}>
        {months.map(([k, v]) => (
          <div key={k} className="flex flex-1 flex-col items-center gap-1">
            <span className="hud text-ink" style={{ fontSize: 10 }}>{lakh(v).replace("₹", "")}</span>
            <span className="block w-full transition-all duration-700" style={{ height: `${(v / max) * H}px`, background: INK }} />
            <span className="hud text-mute">{k.slice(5)}/{k.slice(2, 4)}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function Caption({ children }: { children: string }) {
  return <p className="mt-6 max-w-[520px] text-[14px] leading-[1.55] text-ink/85"><span className="hud text-signal" style={{ marginRight: 10 }}>What you see</span>{children}</p>;
}

export function StoryFigure({ mode, ff, focus }: { mode: 0 | 1 | 2 | 3; ff: ShowcaseFile; focus: Focus }) {
  const gross = ff.gross_credits_inr, circ = ff.circular_credits_inr, rev = ff.true_revenue_inr;
  const other = Math.max(0, gross - circ - rev);
  if (mode === 0 || mode === 1) {
    const loop = focus.loops[0];
    return (
      <div>
        <div className="space-y-3">
          <Bar label="Credits on statement" value={gross} max={gross} color={INK} note={mode === 0 ? "what the file appears to show" : undefined} />
          {mode === 1 ? <>
            <Bar label="Came back in loops" value={circ} max={gross} color={SIGNAL} note="circular money" />
            {other > 1 ? <Bar label="Other credits" value={other} max={gross} color={DIM} /> : null}
            <Bar label="Real revenue" value={rev} max={gross} color={INK} note="what repays a loan" />
          </> : null}
        </div>
        {mode === 0 ? <MonthlyCredits focus={focus} /> : null}
        {mode === 1 && loop ? (
          <div className="mt-8 flex flex-wrap items-center gap-2">
            {loop.path.map((p, i) => (
              <span key={i} className="flex items-center gap-2">
                <span className="hud border px-2 py-1" style={{ borderColor: p === "SELF" ? INK : SIGNAL, color: p === "SELF" ? INK : SIGNAL }}>{p === "SELF" ? ff.name : p}</span>
                {i < loop.path.length - 1 ? <span className="hud" style={{ color: SIGNAL }}>→</span> : null}
              </span>
            ))}
            <span className="hud text-mute">{loop.occurrences}× · {lakh(loop.total_inr)}{loop.hours != null ? ` · back within ${loop.hours} h` : ""}</span>
          </div>
        ) : null}
        <Caption>{mode === 0
          ? `${ff.name}'s bank statement shows ${lakh(gross)} coming in over six months, steady month after month. On paper, a strong business. Press Separate to see what is real.`
          : `${Math.round((circ / Math.max(1, gross)) * 100)}% of that money was the business's own cash sent to a related party and returned, often within two days. Only ${lakh(rev)} is real trade revenue: the number a loan should be sized on.`}</Caption>
      </div>
    );
  }
  if (mode === 2) {
    const by = new Map<string, Record<string, number>>();
    for (const [ts, amt, cat] of focus.points) {
      const k = ts.slice(0, 7);
      const r = by.get(k) ?? {};
      r[cat] = (r[cat] ?? 0) + amt;
      by.set(k, r);
    }
    const months = Array.from(by.entries()).sort(([a], [b]) => a.localeCompare(b));
    const get = (r: Record<string, number>, c: Category) => r[c] ?? 0;
    const max = Math.max(1, ...months.map(([, r]) => Math.max(get(r, "OPERATING_REVENUE"), get(r, "SUPPLIER_COGS") + get(r, "INFORMAL_EMI_OBLIGATION") + get(r, "PROPRIETOR_PERSONAL_DRAWING") + get(r, "STATUTORY_TAX_GST"))));
    const H = 180;
    return (
      <div>
        <div className="flex items-end gap-4" style={{ height: H + 24 }}>
          {months.map(([k, r]) => {
            const out = [["SUPPLIER_COGS", DIM], ["INFORMAL_EMI_OBLIGATION", SIGNAL], ["PROPRIETOR_PERSONAL_DRAWING", MUTE], ["STATUTORY_TAX_GST", LINE]] as const;
            return (
              <div key={k} className="flex flex-1 flex-col items-center gap-1">
                <div className="ks-cols" style={{ height: H }}>
                  <span className="ks-col transition-all duration-700" style={{ height: `${(get(r, "OPERATING_REVENUE") / max) * H}px`, background: INK }} title="Revenue" />
                  <span className="ks-stack">
                    {out.map(([c, col]) => <span key={c} className="block transition-all duration-700" style={{ height: `${(get(r, c) / max) * H}px`, background: col }} />)}
                  </span>
                </div>
                <span className="hud text-mute">{k.slice(5)}/{k.slice(2, 4)}</span>
              </div>
            );
          })}
        </div>
        <div className="hud mt-3 flex flex-wrap gap-x-4 gap-y-1 text-mute">
          <span><i className="mr-1 inline-block h-2 w-2" style={{ background: INK }} />Revenue in</span>
          <span><i className="mr-1 inline-block h-2 w-2" style={{ background: DIM }} />Suppliers</span>
          <span><i className="mr-1 inline-block h-2 w-2" style={{ background: SIGNAL }} />Informal EMIs</span>
          <span><i className="mr-1 inline-block h-2 w-2" style={{ background: MUTE }} />Owner drawings</span>
        </div>
        <Caption>{`Each month: real revenue (left bar) against what already goes out (right bar). Countersign found informal EMIs of ${lakh(ff.emi_monthly_inr)} a month paid over UPI, invisible to the bureau, and owner drawings of ${lakh(ff.drawings_monthly_inr)}. What is left is the capacity to repay a new loan.`}</Caption>
      </div>
    );
  }
  const p = focus.passport;
  return (
    <div>
      <div className="border p-5 font-mono text-[12px] leading-relaxed" style={{ borderColor: LINE, color: "#B8B1A3" }}>
        <div className="hud text-ink">Underwriting passport · {ff.name}</div>
        <div className="mt-3 break-all"><span className="text-mute">Fingerprint (Merkle root) </span>{p.merkle_root}</div>
        <div className="mt-1"><span className="text-mute">Sealed items </span>{p.leaf_count} transactions and GST returns</div>
        <div className="mt-1 break-all"><span className="text-mute">Signature </span>{p.signature.slice(0, 48)}…</div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <div className="border p-4" style={{ borderColor: INK }}><div className="hud text-ink">File as sent</div><div className="mt-2 text-[15px] text-ink">✓ Verified</div><div className="hud mt-1 text-mute">fingerprint matches</div></div>
        <div className="border p-4" style={{ borderColor: SIGNAL }}><div className="hud" style={{ color: SIGNAL }}>One rupee changed</div><div className="mt-2 text-[15px]" style={{ color: SIGNAL }}>✕ Rejected</div><div className="hud mt-1 text-mute">and it shows which transaction</div></div>
      </div>
      <Caption>Every transaction is sealed into one fingerprint and signed. The partner bank checks the fingerprint itself, in its browser, and sees that nothing was changed after the NBFC underwrote the file. Trust becomes a check, not a phone call.</Caption>
    </div>
  );
}
