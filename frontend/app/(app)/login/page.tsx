"use client";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState, type FormEvent } from "react";
import { AuthShell, Field, errorText } from "@/components/auth-form";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

function LoginForm() {
  const next = useSearchParams().get("next");
  const dest = next && next.startsWith("/") && !next.startsWith("//") ? next : "/cases";
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const go = () => { window.location.href = dest; };
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr(null);
    try { await api.login(email, password); go(); } catch (x) { setErr(errorText(x)); setBusy(false); }
  };
  const demo = async () => {
    setBusy(true); setErr(null);
    try { await api.demoLogin(); go(); } catch (x) { setErr(errorText(x)); setBusy(false); }
  };
  return (
    <AuthShell title="Sign in" sub="Your lender workspace on Countersign.">
      <form onSubmit={submit} noValidate={false}>
        <Field id="email" label="Work email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <Field id="password" label="Password" type="password" value={password} onChange={setPassword} autoComplete="current-password" />
        {err ? <p className="mb-3 rounded border border-stress/40 bg-stress/10 px-2.5 py-1.5 text-[12.5px] text-stress" role="alert" data-testid="auth-error">{err}</p> : null}
        <Button variant="primary" className="w-full" disabled={busy} type="submit" data-testid="login-submit">{busy ? "Signing in…" : "Sign in"}</Button>
      </form>
      <div className="mt-4 border-t border-line pt-4">
        <Button className="w-full" onClick={demo} disabled={busy} data-testid="demo-login">Try the demo workspace</Button>
        <p className="mt-2 text-[11.5px] text-muted">Your own private copy of four synthetic borrowers, kept for 24 hours. No real data.</p>
      </div>
      <p className="mt-4 text-[12.5px] text-muted">New lender? <Link href="/signup" className="text-ink underline">Create a workspace</Link></p>
    </AuthShell>
  );
}

export default function LoginPage() {
  return <Suspense fallback={null}><LoginForm /></Suspense>;
}
