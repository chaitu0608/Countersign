"""Parse Indian bank narrations into channel + counterparty. Covers HDFC-, ICICI- and SBI-style formats."""
from __future__ import annotations

import re

_digits = re.compile(r"\d+")


def normalize(n: str) -> str:
    """Remove reference numbers so embeddings see words, not IDs."""
    return re.sub(r"\s+", " ", _digits.sub("#", n.upper())).strip()


def _vpa_name(vpa: str) -> str:
    local = vpa.split("@")[0]
    return re.sub(r"\d+", "", local).upper() or "UNKNOWN"


def parse(n: str) -> tuple[str, str]:
    """Return (channel, counterparty)."""
    s = n.strip()
    u = s.upper()
    if u.startswith("NACH RTN CHGS"):
        return "NACH", "NACH CHARGES"
    if u.startswith("NACH RTN "):
        return "NACH", " ".join(u.split()[2:-3])
    if u.startswith("ACH D- "):
        return "NACH", u[7:].rsplit("-", 1)[0].strip()
    if u.startswith("NACH/"):
        return "NACH", u.split("/")[1]
    if u.startswith("DEBIT-ACHDR "):
        return "NACH", " ".join(u.split()[1:-1])
    if u.startswith("GST PMT"):
        return "GST", "GSTN"
    if "CHALLAN 281" in u:
        return "GST", "TDS"
    if "CHALLAN 280" in u:
        return "GST", "INCOME TAX DEPT"
    if u.startswith("ATW-"):
        return "ATM", "CASH"
    if u.startswith("CC PAYMENT "):
        return "CARD", u[11:].split(" XXXX")[0]
    if u.startswith("UPI-"):
        return "UPI", u.split("-")[1]
    if u.startswith("UPI/"):
        parts = s.split("/")
        return "UPI", _vpa_name(parts[3]) if len(parts) > 3 else "UNKNOWN"
    m = re.match(r"(BY|TO) TRANSFER-(UPI|NEFT|RTGS|IMPS)", u)
    if m:
        ch = m.group(2)
        if ch == "UPI":
            return "UPI", u.split("/")[3]
        if ch == "IMPS":
            return "IMPS", u.split("/")[-1]
        return ch, u.rsplit("-", 1)[-1]
    for ch in ("NEFT", "RTGS"):
        if u.startswith(ch + " CR-") or u.startswith(ch + " DR-"):
            return ch, u.split("-")[2]
        if u.startswith(ch + "/"):
            return ch, u.split("/")[2]
    if u.startswith("IMPS-"):
        return "IMPS", u.split("-")[2]
    if u.startswith("MMT/IMPS/"):
        return "IMPS", u.split("/")[4]
    return "OTHER", "UNKNOWN"
