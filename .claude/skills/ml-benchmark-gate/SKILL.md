---
name: ml-benchmark-gate
description: Use on any change to ML training, features, labels or the corpus generator; enforces entity-level splits and the Macro-F1 / circular-recall gates.
---
1. Split by MSME entity (train/val/test disjoint). Assert disjointness in code.
2. Fit every learned transform (SVD, scalers, calibration) on train only.
3. Log to backend/artifacts/model_benchmarks.json: macro_f1, per_class_recall, roc_auc_ovr, brier, confusion_matrix, split counts.
4. Fail (non-zero exit) if macro_f1 < 0.88 or CIRCULAR_SELF_TRANSFER recall < 0.85 on test.
5. Never raise a score by leaking labels into features (e.g. a feature computed from the label).
