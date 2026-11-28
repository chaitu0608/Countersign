"""Ingestion of bank statements (CSV, ReBIT AA deposit JSON, PDF) and GST returns, plus PDF tamper forensics."""
from __future__ import annotations

import csv
import io
import json
import re
from datetime import datetime
from pathlib import Path

import pandas as pd

ROW_RE = re.compile(r"^(\d{2}-\d{2}-\d{4})\s+(.*)\s+(\S+)\s+(-|\d+\.\d{2})\s+(-|\d+\.\d{2})\s+(-?\d+\.\d{2})$")


# ---------------- bank statements

def parse_aa_json(raw: bytes | str) -> pd.DataFrame:
    """ReBIT Deposit FI v2.0.0 (attribute names per RESEARCH_BRIEF 2.1)."""
    acct = json.loads(raw)["Account"]
    rows = acct["Transactions"]["Transaction"]
    return pd.DataFrame({
        "txn_id": [t["txnId"] for t in rows],
        "ts": pd.to_datetime([t["transactionTimestamp"][:19] for t in rows]),
        "value_date": [t["valueDate"] for t in rows],
        "type": [t["type"] for t in rows],
        "mode": [t["mode"] for t in rows],
        "amount": [float(t["amount"]) for t in rows],
        "balance": [float(t["currentBalance"]) for t in rows],
        "narration": [t["narration"] for t in rows],
        "reference": [t["reference"] for t in rows],
    })


def parse_csv(raw: bytes | str) -> pd.DataFrame:
    text = raw.decode() if isinstance(raw, bytes) else raw
    rows = list(csv.DictReader(io.StringIO(text)))
    return pd.DataFrame({
        "txn_id": [r["txn_id"] for r in rows],
        "ts": pd.to_datetime([r["transaction_timestamp"] for r in rows]),
        "value_date": [r["value_date"] for r in rows],
        "type": [r["type"] for r in rows],
        "mode": [r["mode"] for r in rows],
        "amount": [float(r["amount"]) for r in rows],
        "balance": [float(r["current_balance"]) for r in rows],
        "narration": [r["narration"] for r in rows],
        "reference": [r["reference"] for r in rows],
    })


def parse_pdf_rows(path: Path) -> list[dict]:
    """Extract statement rows with pdfplumber."""
    import pdfplumber
    out = []
    with pdfplumber.open(str(path)) as pdf:
        for pno, page in enumerate(pdf.pages):
            for line in (page.extract_text() or "").splitlines():
                m = ROW_RE.match(line.strip())
                if not m:
                    continue
                d, nar, ref, dr, cr, bal = m.groups()
                out.append({"page": pno + 1, "date": d, "narration": nar.strip(), "reference": ref,
                            "debit": None if dr == "-" else float(dr), "credit": None if cr == "-" else float(cr),
                            "balance": float(bal)})
    return out


def _pdf_date(s: str | None) -> datetime | None:
    if not s:
        return None
    m = re.match(r"D:(\d{14})", s)
    return datetime.strptime(m.group(1), "%Y%m%d%H%M%S") if m else None


EDIT_TOOLS = ("acrobat", "pymupdf", "ilovepdf", "sejda", "foxit phantom", "pdfescape", "smallpdf", "edit")


def pdf_forensics(path: Path, reference: pd.DataFrame | None = None) -> dict:
    """Structural forensics. Returns document_integrity_score (0-100) and line-level forensic_flags.

    Signals: CreationDate vs ModDate, producer/creator anomalies, incremental-save %%EOF count,
    per-span font family/size deviation in the amount and balance columns, running-balance continuity,
    and (if a reference AA/CSV frame is given) row-level amount/balance mismatches."""
    import pymupdf

    raw = path.read_bytes()
    doc = pymupdf.open(str(path))
    md = doc.metadata or {}
    flags: list[dict] = []
    penalty = 0
    created, modified = _pdf_date(md.get("creationDate")), _pdf_date(md.get("modDate"))
    delta_h = (modified - created).total_seconds() / 3600 if created and modified else 0.0
    if delta_h > 0.01:
        p = 20 if delta_h > 24 else 10
        penalty += p
        flags.append({"kind": "METADATA_DATE", "severity": "high" if p == 20 else "medium",
                      "detail": f"ModDate is {delta_h:.1f} h after CreationDate"})
    producer = (md.get("producer") or "").lower()
    creator = (md.get("creator") or "").lower()
    if any(t in producer for t in EDIT_TOOLS) or (creator and producer and creator.split()[0] not in producer):
        penalty += 15
        flags.append({"kind": "PRODUCER", "severity": "high", "detail": f"Producer '{md.get('producer')}' does not match creator '{md.get('creator')}'"})
    eofs = raw.count(b"%%EOF")
    if eofs > 1:
        penalty += 15 + 5 * (eofs - 2)
        flags.append({"kind": "INCREMENTAL_REVISION", "severity": "high", "detail": f"{eofs} %%EOF markers: file was re-saved {eofs - 1} time(s) after creation"})

    # Font deviation in numeric columns (x >= 550pt: debit, credit, balance)
    spans = []
    for pno in range(doc.page_count):
        for blk in doc[pno].get_text("dict")["blocks"]:
            for line in blk.get("lines", []):
                for s in line["spans"]:
                    if s["bbox"][0] >= 550 and re.fullmatch(r"-?\d+\.\d{2}", s["text"].strip()):
                        spans.append((pno + 1, s))
    if spans:
        fonts = pd.Series([s["font"] for _, s in spans]).value_counts()
        dom_font = fonts.index[0]
        sizes = pd.Series([round(s["size"], 2) for _, s in spans])
        dom_size = sizes.mode().iloc[0]
        bad = [(pg, s) for pg, s in spans if s["font"] != dom_font or abs(s["size"] - dom_size) / dom_size > 0.04]
        for pg, s in bad[:20]:
            flags.append({"kind": "FONT_DEVIATION", "severity": "high", "page": pg, "value": s["text"],
                          "detail": f"'{s['text']}' set in {s['font']} {s['size']:.1f}pt; column uses {dom_font} {dom_size}pt"})
        penalty += min(30, 10 * len(bad))
    doc.close()

    # Running-balance continuity and cross-check against the AA/CSV reference
    rows = parse_pdf_rows(path)
    breaks = 0
    for a, b in zip(rows, rows[1:]):
        delta = (b["credit"] or 0) - (b["debit"] or 0)
        if abs(a["balance"] + delta - b["balance"]) > 0.05:
            breaks += 1
            if breaks <= 20:
                flags.append({"kind": "BALANCE_DISCONTINUITY", "severity": "high", "page": b["page"], "value": b["credit"] or b["debit"],
                              "detail": f"{b['date']}: previous balance {a['balance']:.2f} + movement {delta:.2f} != {b['balance']:.2f}"})
    penalty += min(30, 10 * breaks)
    mismatches = 0
    if reference is not None and len(rows) == len(reference):
        for r_pdf, (_, r_ref) in zip(rows, reference.iterrows()):
            amt = r_pdf["credit"] if r_pdf["credit"] is not None else r_pdf["debit"]
            if amt is not None and abs(amt - r_ref["amount"]) > 0.05:
                mismatches += 1
                if mismatches <= 20:
                    flags.append({"kind": "SOURCE_MISMATCH", "severity": "high", "page": r_pdf["page"], "txn_id": r_ref["txn_id"],
                                  "value": amt, "detail": f"PDF shows {amt:.2f}; Account Aggregator record {r_ref['txn_id']} shows {r_ref['amount']:.2f}"})
        penalty += min(20, 10 * mismatches)
    return {"document_integrity_score": max(0, 100 - penalty), "forensic_flags": flags, "pdf_rows": len(rows),
            "metadata": {"producer": md.get("producer"), "creator": md.get("creator"), "creationDate": md.get("creationDate"),
                         "modDate": md.get("modDate"), "eof_markers": eofs},
            "balance_breaks": breaks, "source_mismatches": mismatches}


# ---------------- GST

def parse_gstr1(raw: bytes | str) -> list[dict]:
    return json.loads(raw)


def parse_gstr3b(raw: bytes | str) -> list[dict]:
    return json.loads(raw)


def parse_gstr2b(raw: bytes | str) -> list[dict]:
    data = json.loads(raw)
    out = []
    for per in data:
        d = per.get("data", per)
        docdata = d.get("docdata", d)  # portal files nest under data.docdata or data (RESEARCH_BRIEF 2.2)
        out.append({"gstin": d.get("gstin"), "rtnprd": d.get("rtnprd"), "gendt": d.get("gendt"), "b2b": docdata.get("b2b", [])})
    return out


def load_bundle(bundle_dir: Path) -> dict:
    bank = parse_aa_json((bundle_dir / "aa_fip_deposit.json").read_text())
    return {
        "bank": bank,
        "aa_raw": json.loads((bundle_dir / "aa_fip_deposit.json").read_text()),
        "gstr1": parse_gstr1((bundle_dir / "gstr1.json").read_text()),
        "gstr3b": parse_gstr3b((bundle_dir / "gstr3b.json").read_text()),
        "gstr2b": parse_gstr2b((bundle_dir / "gstr2b.json").read_text()),
        "pdf_path": bundle_dir / "bank_statement.pdf",
    }
