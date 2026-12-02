"use client";
// Plain, readable figures for the landing page. Each scene answers one question a credit head asks, from the demo
// file's own numbers, with a "What you see" caption. Colours follow the job they do (dataviz method): blue is always
// circular money, aqua always real revenue; outflow categories use a fixed order validated for colour-blind
// separation on the dark surface. Every chart has a legend, direct labels and a hover readout with exact values.
import { useState } from "react";
import type { Category, Showcase, ShowcaseFile } from "@/lib/types";
import { lakh } from "@/lib/utils";

const INK = "#ECE6D8", LINE = "#26231F", SURFACE = "#0A0908", NEUTRAL = "#4A463F";
const OK = "#8CC6A0", BAD = "#E88B7E"; // status colours: reserved, never a series
export const C = { revenue: "#00a888", circular: "#338ced", suppliers: "#e76624", tax: "#9887ef", emi: "#d28e05", drawings: "#e24d8b" };
type Focus = NonNullable<Showcase["focus"]>;

function Swatch({ color, label }: { color: string; label: string }) {
  return <span className="inline-flex items-center gap-2"><i className="inline-block" style={{ width: 10, height: 10, background: color, borderRadius: 2 }} /><span>{label}</span></span>;
}

function Legend({ items }: { items: [string, string][] }) {
  return <div className="hud mt-4 flex flex-wrap gap-x-5 gap-y-2 text-ink" style={{ letterSpacing: "0.08em" }}>{items.map(([c, l]) => <Swatch key={l} color={c} label={l} />)}</div>;
}

export function Caption({ children }: { children: string }) {
  return <p className="mt-6 max-w-[540px] text-[14px] leading-[1.55] text-ink/85"><span className="hud text-signal" style={{ marginRight: 10 }}>What you see</span>{children}</p>;
}

/** Readout line under a chart: shows the hovered month's exact values, or a prompt. */
function Readout({ text }: { text: string | null }) {
  return <p className="hud mt-3 min-h-[16px] text-mute" aria-live="polite" style={{ letterSpacing: "0.06em" }}>{text ?? "Point at a month for exact values"}</p>;
}

function useMonths(focus: Focus) {
  const by = new Map<string, Record<string, number>>();
  for (const [ts, amt, cat] of focus.points) {
    const k = ts.slice(0, 7);
    const r = by.get(k) ?? {};
    r[cat] = (r[cat] ?? 0) + amt;
    by.set(k, r);
  }
  return Array.from(by.entries()).sort(([a], [b]) => a.localeCompare(b));
}
const g = (r: Record<string, number>, c: Category) => r[c] ?? 0;
const mon = (k: string) => `${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][Number(k.slice(5)) - 1]} ${k.slice(2, 4)}`;

/** Vertical stacked month bars: 2px surface gap between segments, 4px rounded top, hover readout. */
function MonthBars({ months, segments, height = 160, label, values = true, scaleMax }: {
  months: [string, Record<string, number>][]; segments: { color: string; value: (r: Record<string, number>) => number; name: string }[];
  height?: number; label: (k: string, r: Record<string, number>) => string; values?: boolean; scaleMax?: number;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const totals = months.map(([, r]) => segments.reduce((a, s) => a + s.value(r), 0));
  const max = scaleMax ?? Math.max(1, ...totals); // charts compared side by side share one scale
  return (
    <div>
      <div className="flex items-end gap-3" style={{ height: height + 22 }} role="img" aria-label="Monthly bar chart; exact values in the readout below">
        {months.map(([k, r], i) => (
          <div key={k} className="cursor-default" style={{ display: "flex", flex: "1 1 0", minWidth: 0, flexDirection: "column", alignItems: "center", gap: 4 }} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0}>
            {values ? <span className="hud text-ink" style={{ fontSize: 10, whiteSpace: "nowrap", opacity: hover === null || hover === i ? 1 : 0.4 }}>{lakh(totals[i]).replace("₹", "")}</span> : null}
            <div style={{ display: "flex", flexDirection: "column-reverse", width: "100%", height: `${(totals[i] / max) * height}px`, gap: 2, opacity: hover === null || hover === i ? 1 : 0.45, transition: "opacity .2s" }}>
              {segments.map((s, j) => {
                const v = s.value(r);
                if (v <= 0) return null;
                const top = segments.slice(j + 1).every((t) => t.value(r) <= 0);
                return <span key={s.name} className="block w-full" style={{ flexGrow: v, flexBasis: 0, minHeight: 2, background: s.color, borderRadius: top ? "4px 4px 0 0" : 0 }} />;
              })}
            </div>
            <span className="hud text-mute" style={{ whiteSpace: "nowrap", fontSize: 10 }}>{mon(k)}</span>
          </div>
        ))}
      </div>
      <Readout text={hover === null ? null : label(months[hover][0], months[hover][1])} />
    </div>
  );
}

/** One horizontal bar split into parts with direct labels inside or beside each part. */
function SplitBar({ parts: input }: { parts: { color: string; value: number; name: string }[] }) {
  let parts = input;
  const total = Math.max(1, parts.reduce((a, p) => a + p.value, 0));
  parts = parts.filter((p) => p.value / total >= 0.005);
  return (
    <div>
      <div className="flex h-10 w-full" style={{ gap: 2 }}>
        {parts.filter((p) => p.value > 0).map((p, i, arr) => (
          <span key={p.name} className="relative flex items-center overflow-hidden" title={`${p.name}: ${lakh(p.value)}`}
            style={{ flexGrow: p.value, flexBasis: 0, background: p.color, borderRadius: `${i === 0 ? 4 : 0}px ${i === arr.length - 1 ? 4 : 0}px ${i === arr.length - 1 ? 4 : 0}px ${i === 0 ? 4 : 0}px` }}>
            {p.value / total > 0.14 ? <span className="hud px-2" style={{ color: SURFACE, letterSpacing: "0.06em" }}>{Math.round((p.value / total) * 100)}%</span> : null}
          </span>
        ))}
      </div>
      <div className="mt-3 grid gap-2" style={{ gridTemplateColumns: `repeat(${parts.filter((p) => p.value > 0).length}, minmax(0, 1fr))` }}>
        {parts.filter((p) => p.value > 0).map((p) => (
          <div key={p.name}><Swatch color={p.color} label="" /><span className="hud text-mute"> {p.name}</span><div className="mt-1 text-[20px] font-medium tabular-nums text-ink">{lakh(p.value)}</div></div>
        ))}
      </div>
    </div>
  );
}

export function StoryFigure({ mode, ff, focus }: { mode: 0 | 1 | 2 | 3; ff: ShowcaseFile; focus: Focus }) {
  const months = useMonths(focus);
  const gross = ff.gross_credits_inr, circ = ff.circular_credits_inr, rev = ff.true_revenue_inr;
  const other = Math.max(0, gross - circ - rev);

  if (mode === 0) {
    return (
      <div>
        <p className="hud text-mute">Money in, as the statement shows it</p>
        <div className="mt-2 flex items-baseline gap-3"><span className="text-[44px] font-medium leading-none tracking-[-0.03em] tabular-nums text-ink">{lakh(gross)}</span><span className="hud text-mute">credits in 6 months</span></div>
        <div className="mt-6">
          <MonthBars months={months} segments={[{ color: INK, name: "Credits", value: (r) => g(r, "OPERATING_REVENUE") + g(r, "CIRCULAR_SELF_TRANSFER") }]}
            label={(k, r) => `${mon(k)} · credits ${lakh(g(r, "OPERATING_REVENUE") + g(r, "CIRCULAR_SELF_TRANSFER"))}`} />
        </div>
        <Caption>{`${ff.name}'s bank statement shows ${lakh(gross)} coming in, steady month after month. On paper, a strong business. Press Separate to see how much of it is real.`}</Caption>
      </div>
    );
  }

  if (mode === 1) {
    const loop = focus.loops[0];
    return (
      <div>
        <p className="hud text-mute">The same {lakh(gross)}, separated</p>
        <div className="mt-3"><SplitBar parts={[{ color: C.revenue, value: rev, name: "Real revenue" }, { color: C.circular, value: circ, name: "Circular money" }, { color: NEUTRAL, value: other, name: "Other credits" }]} /></div>
        <div className="mt-6">
          <MonthBars months={months} height={120} segments={[{ color: C.revenue, name: "Real revenue", value: (r) => g(r, "OPERATING_REVENUE") }, { color: C.circular, name: "Circular", value: (r) => g(r, "CIRCULAR_SELF_TRANSFER") }]}
            label={(k, r) => `${mon(k)} · real revenue ${lakh(g(r, "OPERATING_REVENUE"))} · circular ${lakh(g(r, "CIRCULAR_SELF_TRANSFER"))}`} />
          <Legend items={[[C.revenue, "Real revenue"], [C.circular, "Circular money"]]} />
        </div>
        {loop ? (
          <div className="mt-6 border p-3" style={{ borderColor: LINE }}>
            <p className="hud text-mute">Largest loop found</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              {loop.path.map((p, i) => (
                <span key={i} className="flex items-center gap-2">
                  <span className="hud border px-2 py-1" style={{ borderColor: p === "SELF" ? INK : C.circular, color: p === "SELF" ? INK : "#9ec5f5" }}>{p === "SELF" ? ff.name : p}</span>
                  {i < loop.path.length - 1 ? <span className="hud" style={{ color: "#9ec5f5" }}>→</span> : null}
                </span>
              ))}
              <span className="hud text-mute">{loop.occurrences}× · {lakh(loop.total_inr)}{loop.hours != null ? ` · back within ${loop.hours} h` : ""}</span>
            </div>
          </div>
        ) : null}
        <Caption>{`${Math.round((circ / Math.max(1, gross)) * 100)}% of the money in was the business's own cash sent to a related party and returned, often within two days. Only ${lakh(rev)} is real trade revenue, the number a loan should be sized on.`}</Caption>
      </div>
    );
  }

  if (mode === 2) {
    const out: { color: string; name: string; cat: Category }[] = [
      { color: C.suppliers, name: "Suppliers", cat: "SUPPLIER_COGS" }, { color: C.tax, name: "Tax", cat: "STATUTORY_TAX_GST" },
      { color: C.emi, name: "Informal EMIs", cat: "INFORMAL_EMI_OBLIGATION" }, { color: C.drawings, name: "Owner drawings", cat: "PROPRIETOR_PERSONAL_DRAWING" },
    ];
    const tot = (r: Record<string, number>) => out.reduce((a, o) => a + g(r, o.cat), 0);
    const shared = Math.max(1, ...months.map(([, r]) => Math.max(g(r, "OPERATING_REVENUE"), tot(r))));
    return (
      <div>
        <p className="hud text-mute">Each month: real revenue in, against what already goes out (same scale)</p>
        <div className="mt-4 grid gap-6" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
          <div><p className="hud mb-2 text-ink">In</p>
            <MonthBars months={months} height={130} values={false} scaleMax={shared} segments={[{ color: C.revenue, name: "Revenue", value: (r) => g(r, "OPERATING_REVENUE") }]} label={(k, r) => `${mon(k)} · revenue ${lakh(g(r, "OPERATING_REVENUE"))}`} />
          </div>
          <div><p className="hud mb-2 text-ink">Out</p>
            <MonthBars months={months} height={130} values={false} scaleMax={shared} segments={out.map((o) => ({ color: o.color, name: o.name, value: (r: Record<string, number>) => g(r, o.cat) }))}
              label={(k, r) => `${mon(k)} · out ${lakh(tot(r))}: ${out.map((o) => `${o.name.toLowerCase()} ${lakh(g(r, o.cat))}`).join(" · ")}`} />
          </div>
        </div>
        <Legend items={[[C.revenue, "Real revenue"], ...out.map((o) => [o.color, o.name] as [string, string])]} />
        <Caption>{`Informal EMIs of ${lakh(ff.emi_monthly_inr)} a month are paid over UPI and never show up in a bureau report; owner drawings take ${lakh(ff.drawings_monthly_inr)} more. What is left after these is the real capacity to repay a new loan.`}</Caption>
      </div>
    );
  }

  const p = focus.passport;
  return (
    <div>
      <p className="hud text-mute">The sealed file the partner bank receives</p>
      <div className="mt-3 border p-5 font-mono text-[12px] leading-relaxed" style={{ borderColor: LINE, color: "#B8B1A3" }}>
        <div className="hud text-ink">Underwriting passport · {ff.name}</div>
        <div className="mt-3 break-all"><span className="text-mute">Fingerprint (Merkle root) </span>{p.merkle_root}</div>
        <div className="mt-1"><span className="text-mute">Sealed items </span>{p.leaf_count} transactions and GST returns</div>
        <div className="mt-1 break-all"><span className="text-mute">Signature </span>{p.signature.slice(0, 48)}…</div>
      </div>
      <div className="mt-4 grid gap-3" style={{ gridTemplateColumns: "minmax(0,1fr) minmax(0,1fr)" }}>
        <div className="border p-4" style={{ borderColor: OK }}><div className="hud" style={{ color: OK }}>File as sent</div><div className="mt-2 text-[16px] text-ink">✓ Verified</div><div className="hud mt-1 text-mute">fingerprint matches</div></div>
        <div className="border p-4" style={{ borderColor: BAD }}><div className="hud" style={{ color: BAD }}>One rupee changed</div><div className="mt-2 text-[16px] text-ink">✕ Rejected</div><div className="hud mt-1 text-mute">and it names the transaction</div></div>
      </div>
      <Caption>Every transaction is sealed into one fingerprint and signed. The partner bank re-computes it in its own browser and sees that nothing changed after the NBFC underwrote the file. Trust becomes a check, not a phone call.</Caption>
    </div>
  );
}

