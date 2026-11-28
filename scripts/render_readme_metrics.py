"""Render the measured-metrics section of README.md from backend/artifacts/model_benchmarks.json."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
b = json.loads((ROOT / "backend/artifacts/model_benchmarks.json").read_text())
c, s, f, p = b["categorizer"], b["score_model"], b["forecaster"], b["pdf_forensics"]
t = c["test"]
rows = [
    ("Categorizer Macro-F1, 20 held-out entities", f"{t['macro_f1']:.4f}", "gate ≥ 0.88"),
    ("Categorizer CIRCULAR_SELF_TRANSFER recall", f"{t['per_class_recall']['CIRCULAR_SELF_TRANSFER']:.4f}", "gate ≥ 0.85"),
    ("Categorizer ROC-AUC (OvR macro) / Brier", f"{t['roc_auc_ovr_macro']:.4f} / {t['brier_multiclass']:.4f}", f"{t['n']:,} test transactions"),
    ("Ablation: text only (Macro-F1 / circular recall)", f"{c['ablation_test_macro_f1']['text_only']['macro_f1']:.3f} / {c['ablation_test_macro_f1']['text_only']['circular_recall']:.3f}", "narration alone cannot find round-tripping"),
    ("Ablation: behavior + GST only", f"{c['ablation_test_macro_f1']['behavioral_only']['macro_f1']:.3f} / {c['ablation_test_macro_f1']['behavioral_only']['circular_recall']:.3f}", ""),
    ("Credit score, grouped-CV entity ROC-AUC (240 entities)", f"{s['groupcv_entity_roc_auc']:.3f}", f"Brier {s['groupcv_entity_brier']:.3f} vs base-rate {s['groupcv_base_rate_brier']:.3f}"),
    ("Credit score, test entity ROC-AUC (20 entities)", f"{s['test_entity_roc_auc']:.3f}", f"95% CI {s['test_entity_roc_auc_95ci'][0]}–{s['test_entity_roc_auc_95ci'][1]} (small sample)"),
    ("SHAP additivity, max error", f"{s['shap_max_additivity_error']:.1e}", "gate < 1e-2"),
    ("Forecaster P10–P90 coverage (target 80%)", f"{f['p10_p90_coverage']:.1%}", "after split-conformal calibration"),
    ("Forecaster P50 MAE vs naive", f"₹{f['mae_p50_inr']/1e5:.1f} L vs ₹{f['mae_naive_inr']/1e5:.1f} L", "90-day NOCF"),
    ("PDF forensics: tampered max / clean min score", f"{p['tampered_max_score']} / {p['clean_min_score']}", f"{p['tampered_n']} tampered, {p['clean_n']} clean PDFs"),
]
table = "| Measure | Result | Note |\n|---|---|---|\n" + "\n".join(f"| {a} | {v} | {n} |" for a, v, n in rows)
block = f"<!-- METRICS:START -->\nModel version `{b['model_version']}`, generated {b['generated_at']}. All data synthetic.\n\n{table}\n<!-- METRICS:END -->"
readme = (ROOT / "README.md").read_text()
(ROOT / "README.md").write_text(re.sub(r"<!-- METRICS:START -->.*<!-- METRICS:END -->", block, readme, flags=re.S))
wp = ROOT / "docs" / "WHITEPAPER.md"
if wp.exists():
    wpblock = block.replace("METRICS:START", "WP_METRICS:START").replace("METRICS:END", "WP_METRICS:END")
    wp.write_text(re.sub(r"<!-- WP_METRICS:START -->.*<!-- WP_METRICS:END -->", wpblock, wp.read_text(), flags=re.S))
print("README and whitepaper metrics updated")
