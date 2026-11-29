export type Category = "OPERATING_REVENUE" | "SUPPLIER_COGS" | "PROPRIETOR_PERSONAL_DRAWING" | "CIRCULAR_SELF_TRANSFER" | "INFORMAL_EMI_OBLIGATION" | "STATUTORY_TAX_GST";
export type EwsBand = "STABLE" | "WATCHLIST" | "HIGH_STRESS";

export interface DemoBundle { key: string; name: string; city: string; sector: string; constitution: string; gstin: string; period: string[]; files: string[] }
export interface Entity { id: string; name: string; gstin: string | null; pan_masked: string | null; constitution: string | null; sector: string | null; city: string | null }
export interface CaseSummary { credit_score: number; ews_band: EwsBand; model_version: string; document_integrity_score: number; adjusted_dscr: number; true_operating_revenue_inr: number }
export interface CaseInfo { id: string; status: "QUEUED" | "RUNNING" | "COMPLETE" | "FAILED"; progress: number; stage: string; error: string | null; bundle_key: string | null; requested_amount_inr: number; created_at: string; entity: Entity; summary: CaseSummary | null }
export interface CreateResponse { id: string; status: string; execution: string }

export interface Metrics {
  true_operating_revenue_inr: number; true_operating_revenue_monthly_inr: number; gross_credits_inr: number; net_credit_turnover_inr: number;
  circular_credits_inr: number; abb_inr: number; adjusted_dscr: number; detected_emi_monthly_inr: number; personal_drawings_monthly_inr: number;
  nach_bounces: number; document_integrity_score: number; credit_score: number; ews_band: EwsBand; ews_reasons: string[]; p_stress_12m: number;
  months_observed: number; period_start: string; period_end: string; category_totals_inr: Record<Category, number>; category_counts: Record<Category, number>;
}
export interface Forecast { horizon_days: number; p10_inr: number; p50_inr: number; p90_inr: number; history: { month: string; nocf: number; op_revenue: number }[] }
export interface Attribution { feature: string; label: string; value: number; points: number }
export interface Shap { score: number; score_unclipped: number; base_points: number; attributions: Attribution[]; additivity_error: number; p_stress: number }
export interface OpenInvoice { inum: string; buyer: string; ctin: string; invoice_date: string; value_inr: number; outstanding_inr: number; age_days: number; bucket: string }
export interface MonthlyRecon { period: string; gstr3b_outward_inr: number; bank_operating_credits_inr: number; bank_circular_credits_inr: number; itc_3b_inr: number; itc_2b_inr: number; gstr3b_filing_date: string }
export interface Reconciliation {
  gst_bank_reconciliation_ratio: number | null; invoice_match_rate: number; invoice_match_rate_all: number; itc_mismatch_pct: number | null; filing_discipline_score: number; receivables_gt_45d_inr: number;
  gstr1_b2b_value_inr: number; gstr3b_outward_value_inr: number; bank_operating_credits_inr: number; bank_circular_credits_inr: number; itc_3b_inr: number; itc_2b_inr: number;
  open_invoices: OpenInvoice[]; monthly: MonthlyRecon[];
}
export interface ForensicFlag { kind: string; severity: string; detail: string; page?: number; value?: number; txn_id?: string }
export interface PdfForensics { document_integrity_score: number; forensic_flags: ForensicFlag[]; pdf_rows: number; metadata: Record<string, string | number | null>; balance_breaks?: number; source_mismatches?: number }
export interface FlaggedDay { date: string; score: number; credits_inr: number; debits_inr: number; reasons: string[] }
export interface Anomalies { flagged_days: FlaggedDay[]; n_days: number; nach_bounces: number; window_dressing_days: number; weekly: { week: string; credits: number; debits: number }[] }
export interface StressResult {
  n_paths: number; inputs: { buyer_churn_pct: number; receivable_delay_days: number; rate_shock_bps: number; proposed_loan_inr: number; stressed_rate: number };
  stressed_dscr_p10: number; stressed_dscr_p50: number; stressed_dscr_p90: number; prob_dscr_below_1: number; cash_breach_probability: number;
  safe_sanction_limit_inr: number; collateral_free_tier: boolean; collateral_free_limit_inr: number; stressed_nocf_p50_inr: number; dscr_histogram: { x: number; count: number }[];
}
export interface ResultPayload { metrics: Metrics; forecast: Forecast; shap: Shap; anomalies: Anomalies; reconciliation: Reconciliation; pdf_forensics: PdfForensics; stress_baseline: StressResult; model_version: string; score: number; ews_band: EwsBand }

export interface Txn {
  seq: number; txn_id: string; ts: string; type: "CREDIT" | "DEBIT"; mode: string; channel: string; amount: number; balance: number; narration: string; reference: string;
  counterparty: string; category: Category; category_confidence: number; category_probs: Record<Category, number>; features: Record<string, number>;
  is_circular: boolean; anomaly_score: number | null; gst_invoice_ref: string | null;
}
export interface TxnList { count: number; transactions: Txn[] }

export interface GraphNode { id: string; label: string; kind: string; inflow: number; outflow: number; in_cycle: boolean }
export interface GraphEdge { source: string; target: string; amount: number; count: number; inferred: boolean; circular: boolean }
export interface CycleLeg { debit_txn: string; credit_txn: string; amount: number; hours: number }
export interface Cycle { path: string[]; hops: number; kind: string; occurrences: number; total_inr: number; legs: CycleLeg[] }
export interface Concentration { hhi: number; top1_share: number; top3_share: number; top: { name: string; share: number; amount_inr: number }[] }
export interface Network { nodes: GraphNode[]; edges: GraphEdge[]; cycles: Cycle[]; cycle_count: number; buyer_concentration: Concentration; supplier_concentration: Concentration }

export interface PassportLeaf { index: number; ref: string; hash: string }
export interface Passport {
  payload: { case_id: string; merkle_root: string; underwriting_metrics_hash: string; model_version: string; timestamp: string };
  signature: string; public_key: string; algorithm: string; hash: string; leaf_count: number; leaves: PassportLeaf[];
}
export interface LeafTxn { txn_id: string; ts: string; type: string; amount: number; balance: number; narration: string; reference: string }
export interface GstSummary { return_type: string; period: string; filing_date: string | null; payload_sha256: string }
export interface PassportData { transactions: LeafTxn[]; gst_summaries: GstSummary[]; metrics: Metrics }
export interface ProofStep { position: "left" | "right"; hash: string }
export interface Proof { txn_id: string; leaf_index: number; leaf_data: Record<string, string>; leaf_hash: string; proof: ProofStep[]; merkle_root: string; verified: boolean; signature: string; public_key: string }
export interface VerifyResult { signature_valid: boolean; merkle_root_valid: boolean | null; metrics_hash_valid: boolean | null; tampered: { index: number; ref: string; expected_hash: string | null; actual_hash: string }[]; valid: boolean; recomputed_root?: string }

export interface ClassMetrics { macro_f1: number; accuracy: number; per_class_recall: Record<Category, number>; per_class_f1: Record<Category, number>; roc_auc_ovr_macro: number; brier_multiclass: number; confusion_matrix: { labels: Category[]; matrix: number[][] }; n: number }
export interface Benchmarks {
  synthetic_data: boolean; generated_at: string; model_version: string;
  categorizer: { model: string; split: Record<string, number>; val: ClassMetrics; test: ClassMetrics; ablation_test_macro_f1: Record<string, { macro_f1: number; circular_recall: number }> };
  gate: { macro_f1_min: number; circular_recall_min: number; macro_f1: number; circular_recall: number; passed: boolean };
  score_model: Record<string, string | number | number[] | null>;
  forecaster: Record<string, string | number>;
  pdf_forensics: Record<string, number | boolean | null>;
}
export interface Contribution { feature: string; label: string; value: number | null; contribution: number }
export interface TxnExplain { txn_id: string; predicted: Category; probability: number; bias: number; contributions: Contribution[]; method: string; category_probs: Record<Category, number>; gst_invoice: { inum: string; idt: string; val: number; ctin: string; buyer: string | null; period: string } | null }
export interface ReadinessItem { area: string; item: string; status: "READY" | "PARTIAL" | "MISSING"; finding: string; impact: string; next_step: string }
export interface Readiness { verdict: string; counts: Record<"READY" | "PARTIAL" | "MISSING", number>; items: ReadinessItem[]; model_version: string | null }
export interface AgentStep { agent: string; role: string; started_at: string; duration_ms: number; status: string; output: Record<string, string | number | boolean | null | Record<string, number>> }
export interface TrajectoryResp { steps: AgentStep[]; agents: number; total_ms: number; model_version: string }
export interface AuditEv { seq: number; case_id: string | null; actor: string; role: string; action: string; payload: { amount_inr?: number | null; reason?: string; [k: string]: unknown }; hash: string; prev_hash: string; created_at: string }
export interface DecisionState { status: string; recommendation?: string; maker?: string; checker?: string; amount_inr?: number | null; reason?: string }
export interface DecisionsResp { state: DecisionState; events: AuditEv[]; you: { name: string; role: string; can_make: boolean; can_check: boolean } }
export interface AuditResp { chain: { valid: boolean; events: number; broken_at_seq: number | null; head?: string }; events: AuditEv[] }
export interface PortfolioRow { case_id: string; name: string; sector: string | null; city: string | null; score: number; ews_band: EwsBand; ews_reasons: string[]; p_stress_12m: number; adjusted_dscr: number; true_operating_revenue_monthly_inr: number; document_integrity_score: number; circular_share: number; nach_bounces: number; safe_sanction_limit_inr: number; requested_amount_inr: number; decision: string; analyzed_at: string }
export interface PortfolioResp { borrowers: PortfolioRow[]; count: number; bands: Record<EwsBand, number>; requested_exposure_inr: number; exposure_at_risk_inr: number }
export interface Me { id: string; name: string; email: string; role: "ADMIN" | "MAKER" | "CHECKER"; org: { id: string; name: string; kind?: "lender" | "demo_template" | "demo_sandbox" } }
export interface TeamMember { id: string; name: string; email: string; role: string }
export interface ShowcaseFile { key: string; name: string; city: string | null; score: number; band: EwsBand; integrity: number; nach_bounces: number; adjusted_dscr: number; circular_credits_inr: number; gross_credits_inr: number; itc_mismatch_pct: number | null; loop: Cycle | null; loops: number; period: string[]; agents_seconds: number; true_revenue_inr: number; emi_monthly_inr: number; drawings_monthly_inr: number }
export interface Showcase { available: boolean; demo_login?: boolean; files?: ShowcaseFile[]; focus?: { key: string; name: string; loops: { path: string[]; occurrences: number; total_inr: number; hours: number | null }[]; points: [string, number, Category][]; passport: { merkle_root: string; signature: string; leaf_count: number; model_version: string } }; metrics?: { macro_f1: number | null; circular_recall: number | null; tampered_max_score: number | null; tampered_n: number | null; score_cv_auc: number | null } }
