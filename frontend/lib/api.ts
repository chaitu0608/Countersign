import type { Me, Showcase, TeamMember, AuditResp, DecisionsResp, PortfolioResp, TrajectoryResp, Readiness, TxnExplain, Benchmarks, CaseInfo, CreateResponse, DemoBundle, Network, Passport, PassportData, Proof, ResultPayload, StressResult, TxnList, VerifyResult } from "./types";

/** Same origin by default: Next.js rewrites /api/v1 to the API (see next.config.mjs). */
export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "";

const PUBLIC_PATHS = ["/auth/", "/showcase", "/health", "/readiness", "/models/benchmarks", "/demo-bundles", "/verify"];

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API_BASE}/api/v1${path}`, { cache: "no-store", credentials: "include", ...init });
  if (r.status === 401 && typeof window !== "undefined" && !PUBLIC_PATHS.some((p) => path.startsWith(p))) {
    window.location.href = `/login?next=${encodeURIComponent(window.location.pathname)}`;
  }
  if (!r.ok) {
    const body = await r.text();
    throw new Error(`${r.status} ${path}: ${body.slice(0, 200)}`);
  }
  return (await r.json()) as T;
}
const json = (body: unknown): RequestInit => ({ method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export const api = {
  demoBundles: () => req<DemoBundle[]>("/demo-bundles"),
  createDemo: (key: string) => req<CreateResponse>(`/cases/demo/${key}`, json({})),
  upload: (form: FormData) => req<CreateResponse>("/cases/upload", { method: "POST", body: form }),
  cases: () => req<CaseInfo[]>("/cases"),
  case: (id: string) => req<CaseInfo>(`/cases/${id}`),
  result: (id: string) => req<ResultPayload>(`/cases/${id}/result`),
  transactions: (id: string) => req<TxnList>(`/cases/${id}/transactions`),
  explain: (id: string, txn: string) => req<TxnExplain>(`/cases/${id}/transactions/${encodeURIComponent(txn)}/explain`),
  network: (id: string) => req<Network>(`/cases/${id}/network`),
  stress: (id: string, body: { buyer_churn_pct: number; receivable_delay_days: number; rate_shock_bps: number }) => req<StressResult>(`/cases/${id}/stress-test`, json(body)),
  passport: (id: string) => req<Passport>(`/cases/${id}/passport`),
  passportData: (id: string) => req<PassportData>(`/cases/${id}/passport/data`),
  proof: (id: string, txn: string) => req<Proof>(`/cases/${id}/passport/proof/${encodeURIComponent(txn)}`),
  verify: (body: { passport: Passport; transactions?: PassportData["transactions"]; gst_summaries?: PassportData["gst_summaries"]; metrics?: PassportData["metrics"] }) => req<VerifyResult>("/verify", json(body)),
  memoMarkdown: async (id: string): Promise<string> => {
    const r = await fetch(`${API_BASE}/api/v1/cases/${id}/credit-memo?format=md`, { cache: "no-store", credentials: "include" });
    if (!r.ok) throw new Error(`${r.status} credit memo`);
    return r.text();
  },
  trajectory: (id: string) => req<TrajectoryResp>(`/cases/${id}/trajectory`),
  decisions: (id: string) => req<DecisionsResp>(`/cases/${id}/decisions`),
  decide: (id: string, body: { action: string; amount_inr?: number; reason?: string }) => req<DecisionsResp>(`/cases/${id}/decisions`, json(body)),
  checkDecision: (id: string, body: { action: string; amount_inr?: number; reason?: string }) => req<{ allowed: boolean; error: string | null }>(`/cases/${id}/decisions/check`, json(body)),
  audit: () => req<AuditResp>("/audit"),
  portfolio: () => req<PortfolioResp>("/portfolio"),
  me: () => req<Me>("/auth/me"),
  login: (email: string, password: string) => req<Me>("/auth/login", json({ email, password })),
  signup: (body: { org_name: string; name: string; email: string; password: string }) => req<Me>("/auth/signup", json(body)),
  demoLogin: (role: "MAKER" | "CHECKER" = "MAKER") => req<Me>(`/auth/demo?role=${role}`, { method: "POST" }),
  logout: () => req<{ ok: boolean }>("/auth/logout", { method: "POST" }),
  team: () => req<TeamMember[]>("/team"),
  invite: (body: { name: string; email: string; role: string; password: string }) => req<TeamMember>("/team", json(body)),
  // Landing data: live from the API, or the bundled snapshot of the same demo file when the API is asleep or offline.
  showcase: async (): Promise<Showcase> => {
    try {
      // a sleeping free backend can take a minute to wake; never make the landing page wait for it
      const live = await Promise.race([req<Showcase>("/showcase"), new Promise<never>((_, no) => setTimeout(() => no(new Error("slow")), 3000))]);
      if (live.available) return live;
    } catch { /* fall back below */ }
    const r = await fetch("/demo/showcase.json", { cache: "force-cache" });
    return (await r.json()) as Showcase;
  },
  readiness: () => req<Readiness>("/readiness"),
  benchmarks: () => req<Benchmarks>("/models/benchmarks"),
};
