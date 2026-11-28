"""Export a static snapshot of real API output for the four demo borrowers (for an offline, shareable demo).
Usage: python backend/scripts/export_snapshot.py OUT_DIR   (needs the stack running on :8000)"""
from __future__ import annotations

import json
import sys
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

API = "http://localhost:8000/api/v1"
KEYS = ["healthy_precision_components", "commingled_kirana_distributor", "circular_trading_textile", "invisible_leverage_stressed"]
CHURN = list(range(0, 101, 10))
DELAY = list(range(0, 121, 15))
BPS = list(range(0, 601, 100))


def call(path: str, body: dict | None = None):
    req = urllib.request.Request(API + path, data=None if body is None else json.dumps(body).encode(),
                                 headers={"Content-Type": "application/json"}, method="POST" if body is not None else "GET")
    with urllib.request.urlopen(req, timeout=120) as r:
        raw = r.read()
        return raw.decode() if "markdown" in r.headers.get("content-type", "") else json.loads(raw)


def main(out: Path) -> None:
    out.mkdir(parents=True, exist_ok=True)
    ids = {}
    for k in KEYS:
        ids[k] = call(f"/cases/demo/{k}", {})["id"]
    for cid in ids.values():
        while call(f"/cases/{cid}")["status"] != "COMPLETE":
            time.sleep(1)
    cases = []
    for k, cid in ids.items():
        info = call(f"/cases/{cid}")
        res = call(f"/cases/{cid}/result")
        tx = call(f"/cases/{cid}/transactions")["transactions"]
        slim = [{f: t[f] for f in ("txn_id", "ts", "type", "channel", "amount", "balance", "narration", "counterparty", "category",
                                    "category_confidence", "category_probs", "gst_invoice_ref", "is_circular")} for t in tx]
        with ThreadPoolExecutor(8) as ex:
            expl = dict(zip([t["txn_id"] for t in tx], ex.map(lambda t, c=cid: call(f"/cases/{c}/transactions/{t['txn_id']}/explain"), tx)))
        grid = {}
        combos = [(c, d, b) for c in CHURN for d in DELAY for b in BPS]
        with ThreadPoolExecutor(8) as ex:
            rs = list(ex.map(lambda x, c=cid: call(f"/cases/{c}/stress-test", {"buyer_churn_pct": x[0], "receivable_delay_days": x[1], "rate_shock_bps": x[2]}), combos))
        for (c, d, b), r in zip(combos, rs):
            grid[f"{c}|{d}|{b}"] = r
        case = {"key": k, "id": cid, "info": info, "result": res, "transactions": slim, "explain": expl,
                "network": call(f"/cases/{cid}/network"), "trajectory": call(f"/cases/{cid}/trajectory"),
                "passport": call(f"/cases/{cid}/passport"), "passport_data": call(f"/cases/{cid}/passport/data"),
                "memo_md": call(f"/cases/{cid}/credit-memo?format=md"), "stress_grid": {"churn": CHURN, "delay": DELAY, "bps": BPS, "results": grid}}
        (out / f"case_{k}.json").write_text(json.dumps(case, separators=(",", ":")))
        cases.append({"key": k, "id": cid, "name": info["entity"]["name"], "city": info["entity"]["city"], "sector": info["entity"]["sector"],
                      "score": res["score"], "band": res["ews_band"]})
        print(k, len(tx), "txns,", len(grid), "stress runs")
    meta = {"exported_at": time.strftime("%Y-%m-%dT%H:%M:%S"), "cases": cases, "portfolio": call("/portfolio"), "benchmarks": call("/models/benchmarks"),
            "readiness": call("/readiness"), "audit": call("/audit")}
    (out / "meta.json").write_text(json.dumps(meta, separators=(",", ":")))
    print("done")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
