import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const button = cva("inline-flex items-center justify-center gap-1.5 border font-mono text-[11px] uppercase tracking-[0.12em] transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", {
  variants: {
    variant: { primary: "border-ink bg-ink text-canvas hover:bg-[#FFFDF6]", outline: "border-ink/40 bg-transparent text-ink hover:border-ink", danger: "border-stress/60 bg-transparent text-stress hover:border-stress" },
    size: { sm: "h-8 px-3", md: "h-9 px-4" },
  },
  defaultVariants: { variant: "outline", size: "md" },
});
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button>>(
  ({ className, variant, size, ...p }, ref) => <button ref={ref} className={cn(button({ variant, size }), className)} {...p} />,
);
Button.displayName = "Button";
