"""Honest production-readiness register shown on the /readiness page.
Live numbers come from model_benchmarks.json; everything else is a stated gap with its fix."""
from __future__ import annotations

READY, PARTIAL, MISSING = "READY", "PARTIAL", "MISSING"


def register(bench: dict | None) -> dict:
    c = (bench or {}).get("categorizer", {}).get("test", {})
    s = (bench or {}).get("score_model", {})
    f = (bench or {}).get("forecaster", {})
    p = (bench or {}).get("pdf_forensics", {})
    items = [
        # ---------- data
        {"area": "Data", "item": "Real borrower data", "status": MISSING,
         "finding": "Every model was trained and tested on synthetic MSMEs produced by the project's own generator.",
         "impact": "Real-world accuracy is unknown. Expect the categorizer to score lower on real narrations.",
         "next_step": "Pilot on 50-200 consented, anonymized statements and GST returns; hand-label a few thousand transactions."},
        {"area": "Data", "item": "Repayment outcomes", "status": MISSING,
         "finding": "The credit score learns a synthetic stress label, not observed defaults.",
         "impact": "The score cannot be used for credit decisions.",
         "next_step": "Back-test against the lender's historical book with out-of-time validation."},
        {"area": "Data", "item": "Live Account Aggregator / GSTN feeds", "status": MISSING,
         "finding": "Inputs are uploaded files in ReBIT and GSTR JSON layouts; there is no FIU or GSP integration.",
         "impact": "No consent flow, no automatic refresh.",
         "next_step": "Integrate through a licensed AA (as FIU) and a GST Suvidha Provider."},
        # ---------- models
        {"area": "Models", "item": "Transaction categorizer", "status": PARTIAL,
         "finding": f"Macro-F1 {c.get('macro_f1', '—')} and circular recall {c.get('per_class_recall', {}).get('CIRCULAR_SELF_TRANSFER', '—')} on 20 held-out synthetic entities.",
         "impact": "Strong on generated data; synthetic narrations are cleaner than real ones.",
         "next_step": "Retrain and re-measure on labelled real statements."},
        {"area": "Models", "item": "Credit readiness score", "status": PARTIAL,
         "finding": f"Grouped-CV ROC-AUC {s.get('groupcv_entity_roc_auc', '—')}; 20-entity test AUC {s.get('test_entity_roc_auc', '—')} (95% CI {s.get('test_entity_roc_auc_95ci', '—')}). Monotone constraints keep every factor pushing the sensible way.",
         "impact": "Weakest engine. Usable for demonstrating explanations, not for decisions.",
         "next_step": "Train on real outcomes; independent model-risk validation."},
        {"area": "Models", "item": "90-day cash-flow forecast", "status": PARTIAL,
         "finding": f"P10-P90 band covers {f.get('p10_p90_coverage', '—')} of outcomes against an 80% target; median error well below a naive baseline.",
         "impact": "Bands are somewhat too narrow.",
         "next_step": "More history per borrower (12-24 months) and seasonality."},
        {"area": "Models", "item": "PDF tamper forensics", "status": READY if p.get("separation") else PARTIAL,
         "finding": f"Tampered max score {p.get('tampered_max_score', '—')}, clean min score {p.get('clean_min_score', '—')} on {p.get('tampered_n', '—')}/{p.get('clean_n', '—')} synthetic PDFs.",
         "impact": "Catches the edit patterns it was built for; real forgers use other tools.",
         "next_step": "Test on real bank PDFs from several banks and known forgeries."},
        # ---------- regulation
        {"area": "Regulation", "item": "Rs 20 lakh collateral-free MSE tier", "status": READY,
         "finding": "RBI MSME (Amendment) Directions 2026, loans sanctioned or renewed from 1 Apr 2026. Verified against RBI.",
         "impact": "Used only to flag the tier; lender policy still decides.", "next_step": "None for the prototype."},
        {"area": "Regulation", "item": "Co-lending rules", "status": PARTIAL,
         "finding": "In force 1 Jan 2026. 10% retention and 5% DLG cap from secondary sources; blended-rate formula and KFS/APR fields unverified.",
         "impact": "The credit memo's co-lending terms are illustrative.",
         "next_step": "Confirm against the RBI Directions text with compliance."},
        {"area": "Regulation", "item": "DPDP Act 2023 / data privacy", "status": MISSING,
         "finding": "No consent records, retention policy or data-principal rights handling.",
         "impact": "Cannot process real personal data.", "next_step": "Privacy review and consent architecture."},
        # ---------- security
        {"area": "Security", "item": "Login and access control", "status": MISSING,
         "finding": "Anyone who can reach the server can read every case.",
         "impact": "Not deployable outside a private demo.", "next_step": "SSO, roles (maker/checker), per-case access."},
        {"area": "Security", "item": "Signing key", "status": PARTIAL,
         "finding": "Ed25519 passport signatures work; the private key is a local file.",
         "impact": "Anyone with server access could sign.", "next_step": "HSM or cloud KMS, key rotation, published public key."},
        {"area": "Security", "item": "Audit trail and maker/checker", "status": PARTIAL,
         "finding": "Credit decisions follow a four-eyes maker/checker flow and every action is written to a hash-chained audit log. The actor name is typed, not authenticated, and page views are not logged.",
         "impact": "The log is tamper-evident, but anyone can claim any name until login exists.", "next_step": "Bind actors to SSO identities and log case views."},
        # ---------- platform
        {"area": "Platform", "item": "Hosting", "status": MISSING,
         "finding": "Runs on one machine. docker-compose.yml is written but untested.",
         "impact": "No shareable live link.", "next_step": "Deploy to a managed host with Postgres and Redis."},
        {"area": "Platform", "item": "Automated tests", "status": READY,
         "finding": "pytest backend suite and a Playwright end-to-end run on the live stack pass in scripts/verify_all.sh.",
         "impact": "Regressions are caught.", "next_step": "Run in CI on every change."},
    ]
    counts = {k: sum(1 for i in items if i["status"] == k) for k in (READY, PARTIAL, MISSING)}
    return {"verdict": "Working prototype. Not ready for real lending decisions.", "counts": counts, "items": items,
            "model_version": (bench or {}).get("model_version")}
