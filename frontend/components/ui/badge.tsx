import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badge = cva("inline-flex items-center gap-1 border px-1.5 py-1 font-mono text-[10.5px] uppercase tracking-[0.1em] leading-none whitespace-nowrap", {
  variants: {
    tone: {
      neutral: "border-line bg-subtle text-ink",
      ok: "border-ok/40 bg-ok/10 text-ok",
      watch: "border-watch/40 bg-watch/10 text-watch",
      stress: "border-stress/40 bg-stress/10 text-stress",
    },
  },
  defaultVariants: { tone: "neutral" },
});
export type BadgeTone = NonNullable<VariantProps<typeof badge>["tone"]>;
export function Badge({ className, tone, ...p }: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badge>) {
  return <span className={cn(badge({ tone }), className)} {...p} />;
}
