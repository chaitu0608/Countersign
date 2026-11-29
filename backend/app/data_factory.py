"""Synthetic Indian MSME data factory.

Generates 6-month case bundles: bank transactions (with per-transaction ground-truth
labels kept in a SEPARATE file), ReBIT AA deposit JSON, a bank-statement PDF, and
GSTR-1 / GSTR-3B / GSTR-2B JSON. All data is synthetic.

Design choices that keep the ML honest:
- Labels are written to labels.csv, never into the statement files.
- Circular-trading partners are drawn from the same business-name pool as genuine
  buyers and suppliers, so names alone cannot reveal circularity.
- Each entity uses one of three bank narration styles.
"""
from __future__ import annotations

import csv
import json
import math
import random
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from pathlib import Path

CLASSES = [
    "OPERATING_REVENUE",
    "SUPPLIER_COGS",
    "PROPRIETOR_PERSONAL_DRAWING",
    "CIRCULAR_SELF_TRANSFER",
    "INFORMAL_EMI_OBLIGATION",
    "STATUTORY_TAX_GST",
]
START = date(2026, 5, 1)
END = date(2026, 10, 31)
STATE_CODES = {"Pune": "27", "Thane": "27", "Mumbai": "27", "Surat": "24", "Ahmedabad": "24",
               "Bengaluru": "29", "Chennai": "33", "Coimbatore": "33", "Ludhiana": "03", "Jaipur": "08",
               "Indore": "23", "Hyderabad": "36", "Kolkata": "19", "Noida": "09"}

BIZ_PREFIX = ["Shree", "Sai", "Om", "Jai", "Laxmi", "Ganesh", "Balaji", "Krishna", "Mahalaxmi", "Navkar",
              "Sunrise", "National", "Orient", "Bharat", "Precision", "Supreme", "Galaxy", "Unique", "Royal",
              "Vardhman", "Kaveri", "Annapurna", "Shakti", "Parshva", "Vinayak", "Siddhi", "Apex", "Pioneer"]
BIZ_CORE = ["Traders", "Enterprises", "Industries", "Agencies", "Distributors", "Polymers", "Textiles",
            "Steel Works", "Auto Components", "Packaging", "Fabricators", "Synthetics", "Foods", "Chemicals",
            "Engineering", "Logistics", "Electricals", "Hardware", "Fasteners", "Castings", "Impex", "Mills"]
BIZ_SUFFIX = ["", " Pvt Ltd", " LLP", " & Co", " Pvt Ltd", ""]
FIRST = ["Ramesh", "Suresh", "Mahesh", "Rajesh", "Anil", "Sunil", "Vikram", "Priya", "Neha", "Kavita", "Amit",
         "Deepak", "Manoj", "Sanjay", "Pooja", "Arun", "Kiran", "Meena", "Rakesh", "Harish", "Lata", "Geeta"]
LAST = ["Patel", "Shah", "Sharma", "Gupta", "Jain", "Agarwal", "Kulkarni", "Iyer", "Reddy", "Nair", "Desai",
        "Mehta", "Joshi", "Rao", "Shetty", "Singh", "Verma", "Bansal", "Goyal", "Naidu"]
BANKS = [("HDFC", "HDFC0001234"), ("ICICI", "ICIC0004321"), ("SBI", "SBIN0005678"),
         ("AXIS", "UTIB0000987"), ("KOTAK", "KKBK0000654"), ("YES", "YESB0000111")]
PERSONAL_MERCHANTS = [("SWIGGY", "swiggy@icici"), ("ZOMATO", "zomato@hdfcbank"), ("AMAZON PAY", "amazonpay@apl"),
                      ("FLIPKART", "flipkart@axisbank"), ("BIGBASKET", "bigbasket@ybl"), ("MAKEMYTRIP", "mmt@icici"),
                      ("NETFLIX", "netflix@hdfcbank"), ("BOOKMYSHOW", "bms@icici"), ("CROMA", "croma@kotak"),
                      ("INDIGO", "indigo@hdfcbank")]
CREDIT_NOTES = ["INV PAYMENT", "SALES", "BILL", "PAYMENT", "AGAINST INV"]
DEBIT_NOTES = ["PURCHASE", "ADVANCE", "BILL", "PAYMENT", "MATERIAL"]
EMI_FORMAL = ["BAJAJ FINANCE", "TATA CAPITAL", "HDB FINANCIAL", "LENDINGKART", "INDIFI", "FULLERTON INDIA"]
EMI_INFORMAL = ["SRI LAKSHMI CHITS", "MAHALAXMI FINANCE", "GANESH CREDIT CO", "SHUBH LABH FINVEST",
                "BALAJI CHIT FUNDS", "OM SAI FINANCE"]


def _money(x: float) -> float:
    return round(x, 2)


@dataclass
class Txn:
    ts: datetime
    type: str  # CREDIT | DEBIT
    amount: float
    narration: str
    channel: str  # UPI | NEFT | RTGS | IMPS | NACH | GST | ATM | CARD | CASH
    reference: str
    label: str
    counterparty: str
    txn_id: str = ""
    balance: float = 0.0
    meta: dict = field(default_factory=dict)


@dataclass
class Profile:
    key: str
    name: str
    city: str
    sector: str
    constitution: str
    monthly_revenue: float
    n_buyers: int
    top_buyer_share: float
    pay_delay_mean: float
    cogs_ratio: float
    commingling: int  # personal drawings per month
    emi_lenders: int
    informal_emi: bool
    bounce_rate: float
    circular: bool
    circular_intensity: int  # loops per month
    window_dressing: bool
    itc_overclaim: float  # 3B ITC / 2B ITC - 1
    late_filing_prob: float
    retail_upi: int  # B2C UPI credits per month
    style: str  # hdfc | icici | sbi
    gst_rate: float = 0.18
    unpaid_tail: float = 0.0  # extra share of last-2-month invoices left unpaid
    stress_label: int = 0
    tampered_pdf: bool = False
    buyer_supplier_overlap: bool = False  # some counterparties both buy from and sell to the MSME (job-work)
    back_to_back: int = 0  # genuine matched-amount sale->purchase pairs per month (hard negatives)


class Factory:
    def __init__(self, seed: int):
        self.r = random.Random(seed)

    # ---------- identity helpers
    def biz_name(self) -> str:
        r = self.r
        return f"{r.choice(BIZ_PREFIX)} {r.choice(BIZ_CORE)}{r.choice(BIZ_SUFFIX)}"

    def person(self) -> str:
        return f"{self.r.choice(FIRST)} {self.r.choice(LAST)}"

    def pan(self, kind: str = "P") -> str:
        r = self.r
        letters = "".join(r.choice("ABCDEFGHJKLMNPQRSTUVWXYZ") for _ in range(3))
        return f"{letters}{kind}{r.choice('ABCDEFGHJKLMNPRSTUVWXYZ')}{r.randint(1000, 9999)}{r.choice('ABCDEFGHJKLMNPQRSTUVWXYZ')}"

    def gstin(self, city: str, pan: str | None = None) -> str:
        sc = STATE_CODES.get(city, "27")
        return f"{sc}{pan or self.pan('C')}1Z{self.r.choice('0123456789ABCDEFGHJK')}"

    def vpa(self, name: str) -> str:
        base = "".join(ch for ch in name.lower() if ch.isalnum())[:10] or "user"
        return f"{base}{self.r.randint(1, 99)}@{self.r.choice(['okaxis', 'okhdfcbank', 'oksbi', 'ybl', 'paytm', 'ibl'])}"

    def ref(self, n: int = 12) -> str:
        return "".join(self.r.choice("0123456789") for _ in range(n))

    def utr(self, bank: str) -> str:
        return f"{bank[:4].upper()}N{self.r.randint(10**15, 10**16 - 1)}"

    # ---------- narration formats (three bank styles)
    def narr(self, style: str, channel: str, direction: str, name: str, note: str = "", vpa: str = "", bank: str = "HDFC") -> tuple[str, str]:
        r = self.r
        nm = name.upper()
        if channel == "UPI":
            ref = self.ref(12)
            vpa = vpa or self.vpa(name)
            if style == "hdfc":
                return f"UPI-{nm}-{vpa}-{bank}0000{r.randint(100, 999)}-{ref}-{note or 'PAYMENT'}", ref
            if style == "icici":
                return f"UPI/{ref}/{note or 'Pay'}/{vpa}/{bank} Bank/{('CR' if direction == 'CREDIT' else 'DR')}", ref
            return f"{'BY' if direction == 'CREDIT' else 'TO'} TRANSFER-UPI/{('CR' if direction == 'CREDIT' else 'DR')}/{ref}/{nm}/{bank}/{vpa}/{note or 'UPI'}", ref
        if channel in ("NEFT", "RTGS"):
            utr = self.utr(bank)
            if style == "hdfc":
                return f"{channel} {('CR' if direction == 'CREDIT' else 'DR')}-{bank}0000123-{nm}-{note or 'INV PAYMENT'}-{utr}", utr
            if style == "icici":
                return f"{channel}/{utr}/{nm}/{note or 'BILL'}", utr
            return f"{'BY' if direction == 'CREDIT' else 'TO'} TRANSFER-{channel} UTR NO: {utr}-{nm}", utr
        if channel == "IMPS":
            ref = self.ref(12)
            if style == "hdfc":
                return f"IMPS-{ref}-{nm}-{bank}-XXXXXXXX{r.randint(1000, 9999)}-{note or 'IMPS'}", ref
            if style == "icici":
                return f"MMT/IMPS/{ref}/{note or 'IMPS'}/{nm}/{bank}", ref
            return f"{'BY' if direction == 'CREDIT' else 'TO'} TRANSFER-IMPS/{ref}/{nm}", ref
        if channel == "NACH":
            umrn = f"{bank[:4]}{self.ref(16)}"
            if note == "RTN":
                return f"NACH RTN {nm} {umrn} INSUFFICIENT FUNDS", umrn
            if note == "CHG":
                return f"NACH RTN CHGS INCL GST {umrn}", umrn
            if style == "hdfc":
                return f"ACH D- {nm}-{umrn}", umrn
            if style == "icici":
                return f"NACH/{nm}/{umrn}", umrn
            return f"DEBIT-ACHDr {nm} {umrn}", umrn
        if channel == "GST":
            cpin = self.ref(14)
            if note == "TDS":
                return f"TAX PAYMENT CHALLAN 281 TDS CIN {self.ref(17)}", cpin
            if note == "ADV":
                return f"ITD ADVANCE TAX CHALLAN 280 CIN {self.ref(17)}", cpin
            return f"GST PMT CPIN {cpin} GSTIN {name}", cpin
        if channel == "ATM":
            ref = self.ref(6)
            return f"ATW-{r.randint(400000, 499999)}XXXXXX{r.randint(1000, 9999)}-S1AW{ref}-{note or 'CASH WDL'}", ref
        if channel == "CARD":
            ref = self.ref(10)
            return f"CC PAYMENT {nm} XXXX{r.randint(1000, 9999)} REF {ref}", ref
        raise ValueError(channel)

    # ---------- main generator
    def generate(self, p: Profile) -> dict:
        r = self.r
        bank, ifsc = r.choice(BANKS)
        pan = self.pan("F" if p.constitution == "Partnership" else ("C" if "Pvt" in p.constitution else "P"))
        gstin = self.gstin(p.city, pan)
        owner = self.person()
        txns: list[Txn] = []

        def ts_on(d: date, lo: int = 9, hi: int = 19) -> datetime:
            return datetime(d.year, d.month, d.day, r.randint(lo, hi), r.randint(0, 59), r.randint(0, 59))

        def add(d: date, typ: str, amt: float, ch: str, name: str, label: str, note: str = "", vpa: str = "", meta: dict | None = None) -> Txn:
            nar, ref = self.narr(p.style, ch, typ, name, note, vpa, bank)
            t = Txn(ts_on(d), typ, _money(amt), nar, ch, ref, label, name, meta=meta or {})
            txns.append(t)
            return t

        # Buyers with concentration
        buyers = [(self.biz_name(), self.gstin(r.choice(list(STATE_CODES)))) for _ in range(p.n_buyers)]
        rest = (1 - p.top_buyer_share)
        raw = [r.random() + 0.2 for _ in range(p.n_buyers - 1)]
        weights = [p.top_buyer_share] + [rest * w / sum(raw) for w in raw] if p.n_buyers > 1 else [1.0]
        suppliers = [(self.biz_name(), self.gstin(r.choice(list(STATE_CODES)))) for _ in range(r.randint(3, 8))]
        if p.buyer_supplier_overlap:
            suppliers += buyers[: min(2, len(buyers))]

        gstr1_inv: list[dict] = []
        gstr2b_inv: list[dict] = []
        months = [(2026, m) for m in range(5, 11)]
        circular_partners = [(self.biz_name(), self.gstin(r.choice(list(STATE_CODES)))) for _ in range(r.randint(4, 6))] if p.circular else []
        sinks = circular_partners[: len(circular_partners) // 2]  # receive from the MSME
        sources = circular_partners[len(circular_partners) // 2:]  # send to the MSME

        # --- B2B sales invoices and their bank receipts
        for (y, m) in months:
            month_days = (date(y, m % 12 + 1, 1) if m < 12 else date(y + 1, 1, 1)) - date(y, m, 1)
            n_inv = max(4, int(r.gauss(14, 3)))
            target = p.monthly_revenue * (1 - min(0.5, p.retail_upi * 900 / max(p.monthly_revenue, 1)))
            vals = [r.random() + 0.3 for _ in range(n_inv)]
            for v in vals:
                txval = _money(target * v / sum(vals) / (1 + p.gst_rate))
                bi = r.choices(range(p.n_buyers), weights=weights)[0]
                bname, bgst = buyers[bi]
                idt = date(y, m, 1) + timedelta(days=r.randint(0, month_days.days - 1))
                tax = _money(txval * p.gst_rate)
                val = _money(txval + tax)
                inum = f"INV/{y % 100}{m:02d}/{len(gstr1_inv) + 1:04d}"
                gstr1_inv.append({"ctin": bgst, "x_trdnm": bname, "inum": inum, "idt": idt, "val": val, "txval": txval, "tax": tax})
                delay = max(0, int(r.lognormvariate(math.log(max(p.pay_delay_mean, 1)), 0.5)))
                if idt >= END - timedelta(days=60) and r.random() < p.unpaid_tail:
                    delay = 999
                pay = idt + timedelta(days=delay)
                if pay <= END:
                    amt = val * (0.99 if r.random() < 0.3 else 1.0)  # some buyers deduct 1% TDS
                    ch = r.choices(["NEFT", "RTGS", "UPI", "IMPS"], [5, 2 if amt > 200000 else 0, 2, 1])[0]
                    if r.random() < 0.2:  # paid in two installments
                        part = r.uniform(0.3, 0.7)
                        add(pay, "CREDIT", amt * part, ch, bname, "OPERATING_REVENUE", note=r.choice(CREDIT_NOTES), meta={"inum": inum})
                        if pay + timedelta(days=10) <= END:
                            add(pay + timedelta(days=r.randint(5, 20)) if pay + timedelta(days=20) <= END else pay + timedelta(days=3), "CREDIT", amt * (1 - part), ch, bname, "OPERATING_REVENUE", note=r.choice(CREDIT_NOTES), meta={"inum": inum})
                    else:
                        add(pay, "CREDIT", amt, ch, bname, "OPERATING_REVENUE", note=r.choice(CREDIT_NOTES + [inum.replace("/", "")]), meta={"inum": inum})
            # retail UPI (B2C, not in GSTR-1 B2B)
            for _ in range(p.retail_upi):
                d = date(y, m, 1) + timedelta(days=r.randint(0, month_days.days - 1))
                add(d, "CREDIT", r.uniform(120, 1800), "UPI", self.person(), "OPERATING_REVENUE", note="Sale")

        # --- supplier purchases (GSTR-2B inward) and payments
        for (y, m) in months:
            month_days = (date(y, m % 12 + 1, 1) if m < 12 else date(y + 1, 1, 1)) - date(y, m, 1)
            n = max(3, int(r.gauss(8, 2)))
            purchase = p.monthly_revenue * p.cogs_ratio
            vals = [r.random() + 0.3 for _ in range(n)]
            for v in vals:
                sname, sgst = r.choice(suppliers)
                txval = _money(purchase * v / sum(vals) / (1 + p.gst_rate))
                tax = _money(txval * p.gst_rate)
                d = date(y, m, 1) + timedelta(days=r.randint(0, month_days.days - 1))
                gstr2b_inv.append({"ctin": sgst, "trdnm": sname, "inum": f"S/{self.ref(5)}", "dt": d, "val": _money(txval + tax), "txval": txval, "tax": tax})
                pay = d + timedelta(days=r.randint(5, 40))
                if pay <= END:
                    ch = r.choices(["NEFT", "RTGS", "UPI", "IMPS"], [5, 1 if txval > 200000 else 0, 2, 1])[0]
                    if r.random() < 0.25:  # part payment / on-account payment
                        part = r.uniform(0.3, 0.7)
                        add(pay, "DEBIT", (txval + tax) * part, ch, sname, "SUPPLIER_COGS", note=r.choice(DEBIT_NOTES))
                        later = pay + timedelta(days=r.randint(5, 25))
                        if later <= END:
                            add(later, "DEBIT", (txval + tax) * (1 - part), ch, sname, "SUPPLIER_COGS", note=r.choice(DEBIT_NOTES))
                    else:
                        add(pay, "DEBIT", txval + tax, ch, sname, "SUPPLIER_COGS", note=r.choice(DEBIT_NOTES))

        # --- statutory: GST cash payment ~20th, TDS quarterly, advance tax
        for (y, m) in months:
            out_tax = sum(i["tax"] for i in gstr1_inv if (i["idt"].year, i["idt"].month) == (y, m))
            itc = sum(i["tax"] for i in gstr2b_inv if (i["dt"].year, i["dt"].month) == (y, m)) * (1 + p.itc_overclaim)
            cash = max(out_tax - itc, out_tax * 0.08)
            pm = (y, m + 1) if m < 12 else (y + 1, 1)
            day = 20 if r.random() > p.late_filing_prob else r.randint(21, 28)
            d = date(pm[0], pm[1], min(day, 28))
            if d <= END:
                add(d, "DEBIT", cash, "GST", gstin, "STATUTORY_TAX_GST", note="GST")
            if m in (6, 9):
                d2 = date(y, m + 1, 7)
                add(d2, "DEBIT", p.monthly_revenue * r.uniform(0.004, 0.01), "GST", gstin, "STATUTORY_TAX_GST", note="TDS")
            if m in (6, 9):
                add(date(y, m, 15), "DEBIT", p.monthly_revenue * r.uniform(0.01, 0.03), "GST", gstin, "STATUTORY_TAX_GST", note="ADV")

        # --- personal drawings (commingling)
        family = [self.person() for _ in range(3)]
        for (y, m) in months:
            month_days = (date(y, m % 12 + 1, 1) if m < 12 else date(y + 1, 1, 1)) - date(y, m, 1)
            for _ in range(p.commingling):
                d = date(y, m, 1) + timedelta(days=r.randint(0, month_days.days - 1))
                kind = r.random()
                if kind < 0.55:
                    mer, vpa = r.choice(PERSONAL_MERCHANTS)
                    add(d, "DEBIT", r.uniform(180, 6500), "UPI", mer, "PROPRIETOR_PERSONAL_DRAWING", note=r.choice(["Order", "Payment", "Food", "Shopping"]), vpa=vpa)
                elif kind < 0.7:
                    add(d, "DEBIT", r.uniform(8000, 95000), "CARD", r.choice(["HDFC BANK CREDIT CARD", "ICICI CREDIT CARD", "SBI CARD", "AMEX"]), "PROPRIETOR_PERSONAL_DRAWING")
                elif kind < 0.85:
                    add(d, "DEBIT", r.choice([2000, 5000, 10000, 20000]), "ATM", owner, "PROPRIETOR_PERSONAL_DRAWING")
                else:
                    add(d, "DEBIT", r.uniform(5000, 60000), r.choice(["UPI", "IMPS"]), r.choice(family), "PROPRIETOR_PERSONAL_DRAWING", note=r.choice(["home", "fees", "family", "rent"]))

        # --- EMI obligations (formal NACH and informal UPI/IMPS), with bounces
        for li in range(p.emi_lenders):
            informal = p.informal_emi and li == 0  # first lender informal (UPI/IMPS), the rest NACH-mandated
            lender = r.choice(EMI_INFORMAL if informal else EMI_FORMAL)
            emi = _money(p.monthly_revenue * r.uniform(0.03, 0.09))
            dom = r.randint(2, 10)
            for (y, m) in months:
                d = date(y, m, dom) + timedelta(days=r.choice([0, 0, 0, 1, -1]))
                if informal:
                    add(d, "DEBIT", emi, r.choice(["UPI", "IMPS"]), lender, "INFORMAL_EMI_OBLIGATION", note=r.choice(["EMI", "INSTALLMENT", "KIST", "CHIT"]))
                else:
                    add(d, "DEBIT", emi, "NACH", lender, "INFORMAL_EMI_OBLIGATION")
                    if r.random() < p.bounce_rate:
                        add(d, "CREDIT", emi, "NACH", lender, "INFORMAL_EMI_OBLIGATION", note="RTN")
                        add(d + timedelta(days=1), "DEBIT", 590.0, "NACH", lender, "INFORMAL_EMI_OBLIGATION", note="CHG")
                        add(d + timedelta(days=r.randint(3, 7)), "DEBIT", emi, "NACH", lender, "INFORMAL_EMI_OBLIGATION")

        # --- genuine back-to-back trades: a real buyer pays, a real supplier is paid a near-equal amount within 72h.
        # These are legitimate and look like round-tripping; they are the hard negatives for circular detection.
        for (y, m) in months:
            month_days = (date(y, m % 12 + 1, 1) if m < 12 else date(y + 1, 1, 1)) - date(y, m, 1)
            for _ in range(p.back_to_back):
                d = date(y, m, 1) + timedelta(days=r.randint(0, month_days.days - 4))
                amt = r.choice([r.uniform(150000, 900000), round(r.uniform(2, 9)) * 100000.0])
                bi = r.choices(range(p.n_buyers), weights=weights)[0]
                bname, bgst = buyers[bi]
                sname, sgst = r.choice(suppliers)
                hours = r.randint(3, 70)
                ch = r.choice(["NEFT", "RTGS", "IMPS"])
                t1 = add(d, "CREDIT", amt, ch, bname, "OPERATING_REVENUE", note=r.choice(CREDIT_NOTES))
                out_amt = amt * r.uniform(0.993, 1.0)
                t2 = add(d, "DEBIT", out_amt, ch, sname, "SUPPLIER_COGS", note=r.choice(DEBIT_NOTES))
                t1.ts = datetime(d.year, d.month, d.day, r.randint(9, 15), r.randint(0, 59))
                t2.ts = t1.ts + timedelta(hours=hours)
                inum = f"INV/{y % 100}{m:02d}/B{r.randint(100, 999)}"
                gstr1_inv.append({"ctin": bgst, "x_trdnm": bname, "inum": inum, "idt": d, "val": _money(amt), "txval": _money(amt / (1 + p.gst_rate)), "tax": _money(amt - amt / (1 + p.gst_rate))})
                gstr2b_inv.append({"ctin": sgst, "trdnm": sname, "inum": f"S/{self.ref(5)}", "dt": d, "val": _money(out_amt), "txval": _money(out_amt / (1 + p.gst_rate)), "tax": _money(out_amt - out_amt / (1 + p.gst_rate))})

        # --- circular trading: A->B->A and A->B->C->A matched-amount loops within 72h
        circ_invoices = []
        if p.circular:
            for (y, m) in months:
                month_days = (date(y, m % 12 + 1, 1) if m < 12 else date(y + 1, 1, 1)) - date(y, m, 1)
                for _ in range(p.circular_intensity):
                    d = date(y, m, 1) + timedelta(days=r.randint(0, month_days.days - 4))
                    amt = r.choice([r.uniform(150000, 900000), round(r.uniform(2, 9)) * 100000.0])
                    out_first = r.random() < 0.6
                    hours = r.randint(4, 70)
                    if r.random() < 0.3:  # A -> B -> A
                        b = back = r.choice(circular_partners)
                    else:  # A -> B -> C -> A through one-way sink and source entities
                        b, back = (r.choice(sinks), r.choice(sources)) if out_first else (r.choice(sources), r.choice(sinks))
                    ret_amt = amt * r.uniform(0.995, 1.0)
                    d2 = d + timedelta(hours=hours)
                    ch = r.choice(["NEFT", "RTGS", "IMPS"])
                    if out_first:
                        t1 = add(d, "DEBIT", amt, ch, b[0], "CIRCULAR_SELF_TRANSFER", note=r.choice(DEBIT_NOTES))
                        t2 = add(d2.date() if isinstance(d2, datetime) else d2, "CREDIT", ret_amt, ch, back[0], "CIRCULAR_SELF_TRANSFER", note=r.choice(CREDIT_NOTES + [f"INV{y % 100}{m:02d}{r.randint(1, 60):04d}"]))
                        # Inflated GSTR-1: invoice "sold" to the returning partner
                        circ_invoices.append({"ctin": back[1], "x_trdnm": back[0], "inum": f"INV/{y % 100}{m:02d}/C{len(circ_invoices) + 1:03d}", "idt": d, "val": _money(ret_amt), "txval": _money(ret_amt / (1 + p.gst_rate)), "tax": _money(ret_amt - ret_amt / (1 + p.gst_rate))})
                    else:
                        t1 = add(d, "CREDIT", amt, ch, b[0], "CIRCULAR_SELF_TRANSFER", note=r.choice(CREDIT_NOTES + [f"INV{y % 100}{m:02d}{r.randint(1, 60):04d}"]))
                        t2 = add(d2.date() if isinstance(d2, datetime) else d2, "DEBIT", ret_amt, ch, back[0], "CIRCULAR_SELF_TRANSFER", note=r.choice(DEBIT_NOTES))
                        circ_invoices.append({"ctin": b[1], "x_trdnm": b[0], "inum": f"INV/{y % 100}{m:02d}/C{len(circ_invoices) + 1:03d}", "idt": d, "val": _money(amt), "txval": _money(amt / (1 + p.gst_rate)), "tax": _money(amt - amt / (1 + p.gst_rate))})
                    t1.ts = datetime(d.year, d.month, d.day, r.randint(9, 15), r.randint(0, 59))
                    t2.ts = t1.ts + timedelta(hours=hours)
                if p.window_dressing:
                    last = date(y, m, month_days.days)
                    amt = round(r.uniform(15, 40)) * 100000.0
                    b = r.choice(circular_partners)
                    t1 = add(last, "CREDIT", amt, "RTGS", b[0], "CIRCULAR_SELF_TRANSFER", note=r.choice(CREDIT_NOTES))
                    t1.ts = datetime(last.year, last.month, last.day, 16, r.randint(0, 59))
                    nxt = last + timedelta(days=r.randint(1, 2))
                    if nxt <= END:
                        t2 = add(nxt, "DEBIT", amt, "RTGS", b[0], "CIRCULAR_SELF_TRANSFER", note=r.choice(DEBIT_NOTES))
                        t2.ts = t1.ts + timedelta(hours=r.randint(18, 60))
            gstr1_inv.extend(circ_invoices)

        # --- order, ids, balances
        txns.sort(key=lambda t: t.ts)
        opening = max(50000.0, p.monthly_revenue * r.uniform(0.15, 0.6))
        bal = opening
        for i, t in enumerate(txns):
            bal += t.amount if t.type == "CREDIT" else -t.amount
            t.balance = _money(bal)
            t.txn_id = f"{bank[:2]}{t.ts:%y%m%d}{i:05d}"

        return {
            "profile": p, "bank": bank, "ifsc": ifsc, "pan": pan, "gstin": gstin, "owner": owner,
            "opening_balance": _money(opening), "txns": txns, "gstr1": gstr1_inv, "gstr2b": gstr2b_inv,
            "buyers": buyers, "suppliers": suppliers, "circular_partners": circular_partners,
        }


# ---------------- exporters

def mode_of(channel: str) -> str:
    # ReBIT `mode` values used here are UNVERIFIED conventions (see RESEARCH_BRIEF 2.1).
    return {"UPI": "UPI", "NEFT": "FT", "RTGS": "FT", "IMPS": "FT", "NACH": "OTHERS", "GST": "OTHERS",
            "ATM": "ATM", "CARD": "CARD", "CASH": "CASH"}[channel]


def export_bundle(b: dict, out: Path, gst_late_prob: float, seed: int) -> None:
    r = random.Random(seed)
    p: Profile = b["profile"]
    out.mkdir(parents=True, exist_ok=True)
    txns: list[Txn] = b["txns"]

    with (out / "bank_statement.csv").open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["txn_id", "transaction_timestamp", "value_date", "type", "mode", "amount", "current_balance", "narration", "reference"])
        for t in txns:
            w.writerow([t.txn_id, t.ts.isoformat(), t.ts.date().isoformat(), t.type, mode_of(t.channel), f"{t.amount:.2f}", f"{t.balance:.2f}", t.narration, t.reference])
    with (out / "labels.csv").open("w", newline="") as f:
        w = csv.writer(f)
        w.writerow(["txn_id", "label", "counterparty_truth"])
        for t in txns:
            w.writerow([t.txn_id, t.label, t.counterparty])

    acct = {
        "Account": {
            "type": "deposit", "maskedAccNumber": f"XXXXXXXX{r.randint(1000, 9999)}",
            "linkedAccRef": f"{r.getrandbits(64):016x}", "version": "2.0.0",
            "Profile": {"Holders": {"type": "SINGLE", "Holder": [{
                "name": p.name.upper(), "dob": "", "mobile": f"98{r.randint(10000000, 99999999)}",
                "nominee": "REGISTERED", "landline": "", "address": p.city.upper(), "email": "",
                "pan": b["pan"], "ckycCompliance": "true"}]}},
            "Summary": {"currentBalance": f"{txns[-1].balance:.2f}", "currency": "INR",
                        "exchgeRate": "", "balanceDateTime": f"{END.isoformat()}T23:59:59+05:30",
                        "type": "CURRENT", "branch": p.city.upper(), "facility": "CC",
                        "ifscCode": b["ifsc"], "micrCode": "", "openingDate": "2019-04-01",
                        "currentODLimit": "0", "drawingLimit": "0", "status": "ACTIVE",
                        "Pending": {"amount": "0"}},
            "Transactions": {"startDate": START.isoformat(), "endDate": END.isoformat(), "Transaction": [
                {"txnId": t.txn_id, "type": t.type, "mode": mode_of(t.channel), "amount": f"{t.amount:.2f}",
                 "currentBalance": f"{t.balance:.2f}", "transactionTimestamp": t.ts.isoformat() + "+05:30",
                 "valueDate": t.ts.date().isoformat(), "narration": t.narration, "reference": t.reference}
                for t in txns]},
        }
    }
    (out / "aa_fip_deposit.json").write_text(json.dumps(acct, indent=1))

    # GSTR-1 per period (field names: portal conventions, UNVERIFIED; x_trdnm is a Countersign enrichment field)
    periods = sorted({(i["idt"].year, i["idt"].month) for i in b["gstr1"]})
    g1, g3, g2 = [], [], []
    for (y, m) in periods:
        fp = f"{m:02d}{y}"
        invs = [i for i in b["gstr1"] if (i["idt"].year, i["idt"].month) == (y, m)]
        by_ctin: dict[str, list] = {}
        for i in invs:
            by_ctin.setdefault(i["ctin"], []).append(i)
        due1 = date(y, m + 1, 11) if m < 12 else date(y + 1, 1, 11)
        due3 = date(y, m + 1, 20) if m < 12 else date(y + 1, 1, 20)
        late = r.random() < gst_late_prob
        f1 = due1 + timedelta(days=r.randint(3, 25) if late else -r.randint(0, 3))
        f3 = due3 + timedelta(days=r.randint(3, 30) if late else -r.randint(0, 3))
        intra = True
        g1.append({"gstin": b["gstin"], "fp": fp, "filing_date": f1.isoformat(), "b2b": [
            {"ctin": c, "x_trdnm": lst[0]["x_trdnm"], "inv": [
                {"inum": i["inum"], "idt": i["idt"].strftime("%d-%m-%Y"), "val": i["val"], "pos": c[:2], "rchrg": "N", "inv_typ": "R",
                 "itms": [{"num": 1, "itm_det": {"txval": i["txval"], "rt": round(p.gst_rate * 100),
                                                 "iamt": 0.0 if intra else i["tax"], "camt": _money(i["tax"] / 2), "samt": _money(i["tax"] / 2), "csamt": 0.0}}]}
                for i in lst]} for c, lst in by_ctin.items()]})
        out_tx = sum(i["txval"] for i in invs)
        out_tax = sum(i["tax"] for i in invs)
        inw = [i for i in b["gstr2b"] if (i["dt"].year, i["dt"].month) == (y, m)]
        itc2b = sum(i["tax"] for i in inw)
        itc3b = itc2b * (1 + p.itc_overclaim)
        g3.append({"gstin": b["gstin"], "ret_period": fp, "filing_date": f3.isoformat(),
                   "sup_details": {"osup_det": {"txval": _money(out_tx), "iamt": 0.0, "camt": _money(out_tax / 2), "samt": _money(out_tax / 2), "csamt": 0.0}},
                   "itc_elg": {"itc_avl": [{"ty": "OTH", "iamt": 0.0, "camt": _money(itc3b / 2), "samt": _money(itc3b / 2), "csamt": 0.0}]}})
        by_s: dict[str, list] = {}
        for i in inw:
            by_s.setdefault(i["ctin"], []).append(i)
        g2.append({"data": {"gstin": b["gstin"], "rtnprd": fp, "gendt": (due3 - timedelta(days=6)).strftime("%d-%m-%Y"),
                            "docdata": {"b2b": [{"ctin": c, "trdnm": lst[0]["trdnm"], "inv": [
                                {"inum": i["inum"], "dt": i["dt"].strftime("%d-%m-%Y"), "val": i["val"], "txval": i["txval"],
                                 "igst": 0.0, "cgst": _money(i["tax"] / 2), "sgst": _money(i["tax"] / 2), "cess": 0.0, "itcavl": "Y", "rsn": ""}
                                for i in lst]} for c, lst in by_s.items()]},
                            "itcsumm": {"itcavl": {"nonrevsup": {"b2b": {"igst": 0.0, "cgst": _money(itc2b / 2), "sgst": _money(itc2b / 2), "cess": 0.0}}}}}})
    (out / "gstr1.json").write_text(json.dumps(g1, indent=1))
    (out / "gstr3b.json").write_text(json.dumps(g3, indent=1))
    (out / "gstr2b.json").write_text(json.dumps(g2, indent=1))

    meta = {"key": p.key, "name": p.name, "city": p.city, "sector": p.sector, "constitution": p.constitution,
            "gstin": b["gstin"], "pan": b["pan"], "bank": b["bank"], "opening_balance": b["opening_balance"],
            "period": [START.isoformat(), END.isoformat()], "synthetic": True,
            # ground truth for evaluation only — never read by the inference pipeline
            "truth": {"stress_label": p.stress_label, "circular": p.circular, "tampered_pdf": p.tampered_pdf,
                      "top_buyer_share": p.top_buyer_share}}
    (out / "bundle_meta.json").write_text(json.dumps(meta, indent=1))
    write_statement_pdf(b, out / "bank_statement.pdf", tamper=p.tampered_pdf, seed=seed)


def write_statement_pdf(b: dict, path: Path, tamper: bool, seed: int) -> None:
    import pymupdf

    p: Profile = b["profile"]
    txns: list[Txn] = b["txns"]
    doc = pymupdf.open()
    rows_per_page = 52
    created = "D:20261101103000+05'30'"
    doc.set_metadata({"producer": f"{b['bank']} Bank e-Statement Service", "creator": f"{b['bank']} NetBanking",
                      "title": f"Account Statement {START:%d-%m-%Y} to {END:%d-%m-%Y}",
                      "creationDate": created, "modDate": created})
    cols = [30, 92, 470, 560, 640, 720]  # date, narration, ref, debit, credit, balance
    for start in range(0, len(txns), rows_per_page):
        page = doc.new_page(width=842, height=595)  # A4 landscape
        page.insert_text((30, 32), f"{b['bank']} BANK  |  STATEMENT OF ACCOUNT  |  {p.name.upper()}  |  GSTIN {b['gstin']}", fontname="helv", fontsize=9)
        page.insert_text((30, 46), f"Period {START:%d-%m-%Y} to {END:%d-%m-%Y}   Opening balance {b['opening_balance']:.2f}", fontname="helv", fontsize=7.5)
        hdr = ["Date", "Narration", "Ref No", "Debit", "Credit", "Balance"]
        for x, h in zip(cols, hdr):
            page.insert_text((x, 64), h, fontname="hebo", fontsize=7)
        y = 76
        for t in txns[start:start + rows_per_page]:
            nar = t.narration[:78]
            vals = [t.ts.strftime("%d-%m-%Y"), nar, t.reference[:16],
                    f"{t.amount:.2f}" if t.type == "DEBIT" else "-",
                    f"{t.amount:.2f}" if t.type == "CREDIT" else "-", f"{t.balance:.2f}"]
            for x, v in zip(cols, vals):
                page.insert_text((x, y), v, fontname="helv", fontsize=6.5)
            y += 9.6
    doc.save(str(path), garbage=3, deflate=True)
    doc.close()
    if tamper:
        tamper_pdf(path, seed)


def tamper_pdf(path: Path, seed: int) -> None:
    """Second PyMuPDF pass: overwrite credit amounts on a few rows with a different font,
    then save incrementally (adds a revision and %%EOF) with a later ModDate."""
    import pymupdf

    r = random.Random(seed)
    doc = pymupdf.open(str(path))
    edits = 0
    for pno in r.sample(range(doc.page_count), k=min(3, doc.page_count)):
        page = doc[pno]
        spans = []
        for blk in page.get_text("dict")["blocks"]:
            for line in blk.get("lines", []):
                for s in line["spans"]:
                    x0 = s["bbox"][0]
                    if 635 <= x0 <= 650 and s["text"] not in ("-", "Credit"):
                        spans.append(s)
        for s in r.sample(spans, k=min(2, len(spans))):
            bbox = pymupdf.Rect(s["bbox"])
            page.add_redact_annot(bbox, fill=(1, 1, 1))
            page.apply_redactions(images=pymupdf.PDF_REDACT_IMAGE_NONE)
            inflated = float(s["text"]) * r.uniform(2.5, 4.0)
            page.insert_text((bbox.x0, bbox.y1 - 1.2), f"{inflated:.2f}", fontname="tiro", fontsize=6.9)
            edits += 1
    md = doc.metadata
    md["modDate"] = "D:20261119214512+05'30'"
    md["producer"] = "Adobe Acrobat Pro 2024 / PyMuPDF edit"
    doc.set_metadata(md)
    doc.save(str(path), incremental=True, encryption=pymupdf.PDF_ENCRYPT_KEEP)
    doc.close()
