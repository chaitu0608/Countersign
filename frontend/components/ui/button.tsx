import { cva, type VariantProps } from "class-variance-authority";
import { forwardRef, type ButtonHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const button = cva("inline-flex items-center justify-center gap-1.5 rounded-md border text-[12.5px] font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ink", {
  variants: {
    variant: { primary: "border-ink bg-ink text-white hover:bg-zinc-800", outline: "border-line bg-card text-ink hover:bg-subtle", danger: "border-red-300 bg-card text-stress hover:bg-red-50" },
    size: { sm: "h-7 px-2.5", md: "h-8 px-3" },
  },
  defaultVariants: { variant: "outline", size: "md" },
});
export const Button = forwardRef<HTMLButtonElement, ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof button>>(
  ({ className, variant, size, ...p }, ref) => <button ref={ref} className={cn(button({ variant, size }), className)} {...p} />,
);
Button.displayName = "Button";
