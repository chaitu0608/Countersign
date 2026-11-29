"use client";
import * as S from "@radix-ui/react-slider";

export function Slider({ label, value, min, max, step, unit, onChange, testId }: { label: string; value: number; min: number; max: number; step: number; unit: string; onChange: (v: number) => void; testId: string }) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[12px]">
        <span className="text-muted">{label}</span>
        <span className="num font-medium">{value}{unit}</span>
      </div>
      <S.Root className="relative flex h-4 w-full touch-none select-none items-center" value={[value]} min={min} max={max} step={step} onValueChange={(v) => onChange(v[0])} aria-label={label} data-testid={testId}>
        <S.Track className="relative h-1 grow rounded-full bg-line"><S.Range className="absolute h-full rounded-full bg-ink" /></S.Track>
        <S.Thumb className="block h-3.5 w-3.5 rounded-full border border-ink bg-canvas focus:outline-none focus-visible:ring-2 focus-visible:ring-ink/30" aria-label={label} />
      </S.Root>
    </div>
  );
}
