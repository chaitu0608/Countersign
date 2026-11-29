"use client";
import Link from "next/link";
import { useState, type FormEvent } from "react";
import { AuthShell, Field, errorText } from "@/components/auth-form";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";

export default function SignupPage() {
  const [org, setOrg] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 10) { setErr("Use at least 10 characters for the password."); return; }
    setBusy(true); setErr(null);
    try { await api.signup({ org_name: org, name, email, password }); window.location.href = "/cases"; } catch (x) { setErr(errorText(x)); setBusy(false); }
  };
  return (
    <AuthShell title="Create a lender workspace" sub="You become its admin and can add makers and checkers.">
      <form onSubmit={submit}>
        <Field id="org" label="Lender name" value={org} onChange={setOrg} autoComplete="organization" />
        <Field id="name" label="Your name" value={name} onChange={setName} autoComplete="name" />
        <Field id="email" label="Work email" type="email" value={email} onChange={setEmail} autoComplete="email" />
        <Field id="password" label="Password" type="password" value={password} onChange={setPassword} autoComplete="new-password" hint="At least 10 characters." />
        {err ? <p className="mb-3 rounded border border-stress/40 bg-stress/10 px-2.5 py-1.5 text-[12.5px] text-stress" role="alert" data-testid="auth-error">{err}</p> : null}
        <Button variant="primary" className="w-full" disabled={busy} type="submit" data-testid="signup-submit">{busy ? "Creating…" : "Create workspace"}</Button>
      </form>
      <p className="mt-4 text-[12.5px] text-muted">Already have an account? <Link href="/login" className="text-ink underline">Sign in</Link></p>
    </AuthShell>
  );
}
