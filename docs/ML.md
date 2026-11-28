# Models

| Model | Input | Method | Evaluation |
|---|---|---|---|
| Categorizer | narration + behavior + GST features | MiniLM-L6-v2 → SVD-32 (train only) + 35 features → LightGBM, isotonic calibration on entity-grouped folds | 20 held-out entities; Macro-F1, per-class recall, ROC-AUC, Brier, confusion matrix, ablations |
| Forecaster | trailing 60-day features | LightGBM quantile (0.1/0.5/0.9) on revenue-scaled 90-day NOCF + split-conformal band | Coverage, pinball loss, MAE vs naive |
| Score | 15 cash-flow, GST and forensic features | LightGBM depth 3 with monotone constraints; SHAP TreeExplainer | 240-entity grouped CV + 20-entity test with bootstrap CI |
| Anomalies | daily aggregates per case | PyOD IForest + ECOD rank average | Qualitative (flags with reasons) |
| Loops | matched-amount pairs ≤ 72 h | NetworkX `simple_cycles` on circular-labelled legs | Tested on flagship cases |

Gates (fail the build): Macro-F1 ≥ 0.88, circular-transfer recall ≥ 0.85, SHAP additivity error < 1e-2,
monotonicity of every score factor. Current numbers: `backend/artifacts/model_benchmarks.json` and the `/models` page.

Leakage controls: labels in a separate file; entity-disjoint splits asserted in code; every learned transform fit on
train only; a test fails if text alone can find circular transfers.

Retrain: `python backend/scripts/generate_msme_corpus.py && python backend/scripts/train_all_models.py`.
