"use client";
import type { ReactNode } from "react";

export function AuthShell({ title, sub, children }: { title: string; sub: string; children: ReactNode }) {
  return (
    <div className="mx-auto mt-10 max-w-[400px]">
      <h1 className="text-[22px] font-semibold">{title}</h1>
      <p className="mt-1 text-[13px] text-muted">{sub}</p>
      <div className="mt-6 rounded-md border border-line bg-card p-5">{children}</div>
    </div>
  );
}

export function Field({ id, label, type = "text", value, onChange, autoComplete, hint }: { id: string; label: string; type?: string; value: string; onChange: (v: string) => void; autoComplete?: string; hint?: string }) {
  return (
    <label htmlFor={id} className="mb-3 block text-[12.5px]">
      <span className="mb-1 block font-medium">{label}</span>
      <input id={id} name={id} type={type} value={value} onChange={(e) => onChange(e.target.value)} autoComplete={autoComplete} required
        className="h-9 w-full rounded-md border border-line bg-card px-2.5 text-[13px] outline-none focus:border-ink" />
      {hint ? <span className="mt-1 block text-[11.5px] text-muted">{hint}</span> : null}
    </label>
  );
}

export function errorText(e: unknown): string {
  const m = e instanceof Error ? e.message : String(e);
  const j = m.match(/"detail":"([^"]+)"/);
  return j ? j[1] : m.includes("422") ? "Check the fields and try again." : m;
}
