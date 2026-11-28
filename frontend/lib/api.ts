import type { AuditResp, DecisionsResp, PortfolioResp, TrajectoryResp, Readiness, TxnExplain, Benchmarks, CaseInfo, CreateResponse, DemoBundle, Network, Passport, PassportData, Proof, ResultPayload, StressResult, TxnList, VerifyResult } from "./types";

export const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(`${API_BASE}/api/v1${path}`, { cache: "no-store", ...init });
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
    const r = await fetch(`${API_BASE}/api/v1/cases/${id}/credit-memo?format=md`, { cache: "no-store" });
    if (!r.ok) throw new Error(`${r.status} credit memo`);
    return r.text();
  },
  trajectory: (id: string) => req<TrajectoryResp>(`/cases/${id}/trajectory`),
  decisions: (id: string) => req<DecisionsResp>(`/cases/${id}/decisions`),
  decide: (id: string, body: { actor: string; role: "MAKER" | "CHECKER"; action: string; amount_inr?: number; reason?: string }) => req<DecisionsResp>(`/cases/${id}/decisions`, json(body)),
  checkDecision: (id: string, body: { actor: string; role: "MAKER" | "CHECKER"; action: string; amount_inr?: number; reason?: string }) => req<{ allowed: boolean; error: string | null }>(`/cases/${id}/decisions/check`, json(body)),
  audit: () => req<AuditResp>("/audit"),
  portfolio: () => req<PortfolioResp>("/portfolio"),
  readiness: () => req<Readiness>("/readiness"),
  benchmarks: () => req<Benchmarks>("/models/benchmarks"),
};
