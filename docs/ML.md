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

## Independent review (2026-11-29)
| Question | Finding | Evidence |
|---|---|---|
| Reproducible scores? | Yes. 42 separate analyses of the four demo files gave one score, one model version and one DSCR per file. | Postgres query over all cases, grouped by bundle |
| Consistent feature extraction? | Yes for the same input; features are deterministic functions of the ledger and GST files. | same |
| Leakage in evaluation? | No row or entity leakage: train/val/test are entity-disjoint (32/8/20 entities, overlap 0), transforms fit on train only. The demo borrowers are not in the training corpus by name. | `model_benchmarks.json` `split`; corpus scan |
| What the metrics mean | The corpus and the test set come from the **same synthetic generator**, so F1 0.989 and circular recall 0.977 show the models learn the generator, not that they work on real narrations. | — |
| Over-confidence | Two of four demo files sit on the score clamps (900 and 300) and one shows P(stress 12m) 99.9%. On real data these would need recalibration before any number is shown to a credit committee. | demo files |
| Malformed documents | Empty, non-JSON, wrong-shape and oversize uploads are rejected with clear 4xx messages (tested). Partially valid but semantically wrong files (e.g. GST for another GSTIN) are not yet detected. | `test_upload_abuse_is_rejected` |
| Explanations | Score attributions add up exactly (additivity error ~1e-13); risk signals now label document facts vs forensic checks vs model estimates. | SHAP test; dashboard |
| Retrained in this review? | No. Nothing required it; reproducibility was checked on the existing artifacts. CI retrains from scratch on every push and enforces the gate. | `.github/workflows/ci.yml` |

**Status: demonstration-quality intelligence, not a validated underwriting model.** Validation needs consented real files,
labels from the lender's own outcomes, and an independent review.
