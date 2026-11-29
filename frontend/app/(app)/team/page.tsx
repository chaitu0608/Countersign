"use client";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Field, errorText } from "@/components/auth-form";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/lib/api";
import type { Me, TeamMember } from "@/lib/types";

const ROLE_HELP: Record<string, string> = { ADMIN: "Can do everything, including adding people.", MAKER: "Analyzes files and recommends a decision.", CHECKER: "Confirms or returns a maker's recommendation." };

export default function TeamPage() {
  const [me, setMe] = useState<Me | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [name, setName] = useState(""); const [email, setEmail] = useState(""); const [role, setRole] = useState("CHECKER"); const [pw, setPw] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const load = useCallback(() => { api.me().then(setMe).catch(() => undefined); api.team().then(setTeam).catch(() => undefined); }, []);
  useEffect(load, [load]);
  const submit = async (e: FormEvent) => {
    e.preventDefault(); setMsg(null);
    try { const u = await api.invite({ name, email, role, password: pw }); setMsg({ ok: true, text: `Added ${u.name}. Share the password with them privately.` }); setName(""); setEmail(""); setPw(""); load(); }
    catch (x) { setMsg({ ok: false, text: errorText(x) }); }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1.2fr_1fr]">
      <Card>
        <CardHeader><CardTitle>{me ? me.org.name : "Team"}</CardTitle><span className="text-[11.5px] text-muted">{team.length} people</span></CardHeader>
        <table className="w-full text-[12.5px]" data-testid="team-table">
          <thead className="text-left text-[11px] uppercase tracking-wide text-muted"><tr className="border-b border-line"><th className="px-4 py-2 font-medium">Name</th><th className="px-2 font-medium">Email</th><th className="px-4 font-medium">Role</th></tr></thead>
          <tbody>{team.map((t) => <tr key={t.id} className="border-b border-line last:border-0"><td className="px-4 py-2">{t.name}{me?.id === t.id ? <span className="text-muted"> (you)</span> : null}</td><td className="px-2 text-muted">{t.email}</td><td className="px-4"><Badge>{t.role.toLowerCase()}</Badge></td></tr>)}</tbody>
        </table>
        <CardBody className="text-[12px] text-muted">{Object.entries(ROLE_HELP).map(([k, v]) => <div key={k}><b className="text-ink">{k.toLowerCase()}</b>: {v}</div>)}</CardBody>
      </Card>
      <Card>
        <CardHeader><CardTitle>Add a colleague</CardTitle></CardHeader>
        <CardBody>
          {me && me.role !== "ADMIN" ? <p className="text-[12.5px] text-muted">Only an admin can add people. Ask an admin in your workspace.</p> : (
            <form onSubmit={submit}>
              <Field id="tname" label="Name" value={name} onChange={setName} />
              <Field id="temail" label="Work email" type="email" value={email} onChange={setEmail} />
              <label htmlFor="trole" className="mb-3 block text-[12.5px]"><span className="mb-1 block font-medium">Role</span>
                <select id="trole" value={role} onChange={(e) => setRole(e.target.value)} className="h-9 w-full rounded-md border border-line bg-card px-2 text-[13px]"><option value="MAKER">Maker</option><option value="CHECKER">Checker</option><option value="ADMIN">Admin</option></select>
              </label>
              <Field id="tpw" label="Temporary password" type="password" value={pw} onChange={setPw} autoComplete="new-password" hint="At least 10 characters. Share it privately." />
              {msg ? <p className={`mb-3 text-[12.5px] ${msg.ok ? "text-ok" : "text-stress"}`} role="status" data-testid="invite-msg">{msg.text}</p> : null}
              <Button variant="primary" type="submit" data-testid="invite-submit">Add colleague</Button>
            </form>
          )}
        </CardBody>
      </Card>
    </div>
  );
}
