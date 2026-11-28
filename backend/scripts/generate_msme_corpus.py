"""Generate 60 corpus bundles (40 train/val + 20 held-out test, disjoint entities) and 4 flagship demo bundles."""
from __future__ import annotations

import json
import math
import random
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from backend.app.data_factory import STATE_CODES, Factory, Profile, export_bundle  # noqa: E402

CORPUS = ROOT / "backend" / "corpus"
SAMPLES = ROOT / "backend" / "sample_bundles"
SCORE_EXTRA = ROOT / "backend" / "corpus_score_extra"
N_SCORE_EXTRA = 200  # extra entities used ONLY to train the credit score model (never for test)
SECTORS = ["Auto components", "FMCG distribution", "Textiles", "Fabrication", "Plastics", "Pharma trading",
           "Electricals", "Packaging", "Food processing", "Hardware trading", "Chemicals", "Logistics"]


def stress_label(p: Profile, r: random.Random) -> int:
    """Synthetic outcome: stress event in the next 12 months, drawn from a latent risk that
    depends on the generating parameters (documented as synthetic, not a real default label)."""
    LABEL_SLOPE, LABEL_INTERCEPT = 2.0, -8.0  # documented in model_benchmarks.json
    z = LABEL_INTERCEPT + LABEL_SLOPE * (0.9 * p.emi_lenders * (1.6 if p.informal_emi else 1.0) / 2 + 6.0 * p.bounce_rate
         + 1.4 * p.circular + 2.5 * max(0.0, p.top_buyer_share - 0.35) + 0.03 * (p.pay_delay_mean - 30)
         + 2.0 * p.unpaid_tail + 1.5 * p.late_filing_prob + p.commingling / 30 + 2.0 * max(0.0, p.cogs_ratio - 0.72))
    return int(r.random() < 1 / (1 + math.exp(-z)))


def random_profile(i: int, r: random.Random) -> Profile:
    f = Factory(1000 + i)
    city = r.choice(list(STATE_CODES))
    circular = r.random() < 0.35
    p = Profile(
        key=f"msme_{i:03d}", name=f.biz_name(), city=city, sector=r.choice(SECTORS),
        constitution=r.choice(["Proprietorship", "Partnership", "Pvt Ltd"]),
        monthly_revenue=r.uniform(8e5, 6e6), n_buyers=r.randint(3, 14), top_buyer_share=r.uniform(0.15, 0.75),
        pay_delay_mean=r.uniform(8, 70), cogs_ratio=r.uniform(0.55, 0.8), commingling=r.choice([1, 3, 6, 12, 25]),
        emi_lenders=r.choice([0, 0, 1, 1, 2, 3]), informal_emi=r.random() < 0.5, bounce_rate=r.choice([0, 0, 0.05, 0.15, 0.35]),
        circular=circular, circular_intensity=r.randint(2, 6) if circular else 0, window_dressing=circular and r.random() < 0.5,
        itc_overclaim=r.choice([0, 0, 0.02, 0.1, 0.25]) if not circular else r.uniform(0.1, 0.35),
        late_filing_prob=r.choice([0, 0.1, 0.3, 0.6]), retail_upi=r.choice([0, 0, 10, 40]),
        style=r.choice(["hdfc", "icici", "sbi"]), unpaid_tail=r.choice([0, 0.1, 0.3, 0.5]),
        tampered_pdf=r.random() < 0.15, back_to_back=r.choice([0, 0, 2, 4, 8]), buyer_supplier_overlap=r.random() < 0.35,
    )
    p.stress_label = stress_label(p, r)
    return p


FLAGSHIPS = [
    Profile(key="healthy_precision_components", name="Kulkarni Precision Components Pvt Ltd", city="Pune", sector="Auto components",
            constitution="Pvt Ltd", monthly_revenue=2.6e6, n_buyers=9, top_buyer_share=0.24, pay_delay_mean=22, cogs_ratio=0.62,
            commingling=2, emi_lenders=1, informal_emi=False, bounce_rate=0.0, circular=False, circular_intensity=0,
            window_dressing=False, itc_overclaim=0.0, late_filing_prob=0.0, retail_upi=0, style="hdfc", unpaid_tail=0.0,
            stress_label=0, tampered_pdf=False),
    Profile(key="commingled_kirana_distributor", name="Navkar FMCG Distributors", city="Thane", sector="FMCG distribution",
            constitution="Proprietorship", monthly_revenue=3.1e6, n_buyers=12, top_buyer_share=0.18, pay_delay_mean=15, cogs_ratio=0.68,
            commingling=38, emi_lenders=1, informal_emi=False, bounce_rate=0.0, circular=False, circular_intensity=0,
            window_dressing=False, itc_overclaim=0.02, late_filing_prob=0.1, retail_upi=60, style="icici", unpaid_tail=0.0,
            stress_label=0, tampered_pdf=False),
    Profile(key="circular_trading_textile", name="Vardhman Synthetics & Impex", city="Surat", sector="Textiles",
            constitution="Partnership", monthly_revenue=2.2e6, n_buyers=6, top_buyer_share=0.3, pay_delay_mean=30, cogs_ratio=0.74,
            commingling=5, emi_lenders=1, informal_emi=True, bounce_rate=0.0, circular=True, circular_intensity=6,
            window_dressing=True, itc_overclaim=0.28, late_filing_prob=0.3, retail_upi=0, style="sbi", unpaid_tail=0.1,
            stress_label=1, tampered_pdf=False, back_to_back=4, buyer_supplier_overlap=True),
    Profile(key="invisible_leverage_stressed", name="Shetty Precision Fabricators", city="Bengaluru", sector="Fabrication",
            constitution="Proprietorship", monthly_revenue=3.0e6, n_buyers=5, top_buyer_share=0.68, pay_delay_mean=58, cogs_ratio=0.7,
            commingling=8, emi_lenders=3, informal_emi=True, bounce_rate=0.35, circular=False, circular_intensity=0,
            window_dressing=False, itc_overclaim=0.05, late_filing_prob=0.6, retail_upi=0, style="hdfc", unpaid_tail=0.45,
            stress_label=1, tampered_pdf=True),
]


def main() -> None:
    r = random.Random(20261128)
    for d in (CORPUS, SAMPLES, SCORE_EXTRA):
        shutil.rmtree(d, ignore_errors=True)
        d.mkdir(parents=True)
    split = {"train": [], "val": [], "test": []}
    for i in range(60):
        p = random_profile(i, r)
        part = "train" if i < 32 else ("val" if i < 40 else "test")
        b = Factory(5000 + i).generate(p)
        export_bundle(b, CORPUS / p.key, gst_late_prob=p.late_filing_prob, seed=7000 + i)
        split[part].append(p.key)
    for j, p in enumerate(FLAGSHIPS):
        b = Factory(9000 + j).generate(p)
        export_bundle(b, SAMPLES / p.key, gst_late_prob=p.late_filing_prob, seed=9100 + j)
    extra = []
    for i in range(N_SCORE_EXTRA):
        p = random_profile(1000 + i, r)
        p.key = f"score_extra_{i:03d}"
        export_bundle(Factory(15000 + i).generate(p), SCORE_EXTRA / p.key, gst_late_prob=p.late_filing_prob, seed=17000 + i)
        extra.append(p.key)
    split["score_extra"] = extra
    assert not (set(split["train"]) & set(split["test"]) or set(split["val"]) & set(split["test"]) or set(split["train"]) & set(split["val"]))
    (CORPUS / "split.json").write_text(json.dumps(split, indent=1))
    n = sum(1 for _ in CORPUS.glob("*/labels.csv"))
    print(json.dumps({"corpus_bundles": n, "train": len(split["train"]), "val": len(split["val"]), "test": len(split["test"]),
                      "flagship_bundles": len(FLAGSHIPS), "score_extra": len(extra)}))


if __name__ == "__main__":
    main()
