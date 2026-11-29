"""Normalized, UUID-keyed schema (see ARCHITECTURE.md ERD)."""
from __future__ import annotations

import uuid
from datetime import UTC, datetime

from sqlalchemy import JSON, Boolean, DateTime, Float, ForeignKey, Integer, Numeric, String, Text, Uuid
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship


def _now() -> datetime:
    return datetime.now(UTC)


class Base(DeclarativeBase):
    pass


class Organization(Base):
    """A lender (tenant). Every case and audit event belongs to exactly one organization."""
    __tablename__ = "organizations"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(120))
    # lender | demo_template (seeded, read-only source) | demo_sandbox (one private copy per demo visitor)
    kind: Mapped[str] = mapped_column(String(16), default="lender", server_default="lender", index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class User(Base):
    __tablename__ = "users"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    org_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    name: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(10))  # ADMIN | MAKER | CHECKER
    password_hash: Mapped[str] = mapped_column(String(200))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class Session(Base):
    """Server-side session; only the SHA-256 of the token is stored."""
    __tablename__ = "sessions"
    token_hash: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class MsmeEntity(Base):
    __tablename__ = "msme_entities"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    name: Mapped[str] = mapped_column(String(200))
    gstin: Mapped[str | None] = mapped_column(String(15), index=True)
    pan_masked: Mapped[str | None] = mapped_column(String(12))
    constitution: Mapped[str | None] = mapped_column(String(40))
    sector: Mapped[str | None] = mapped_column(String(80))
    city: Mapped[str | None] = mapped_column(String(80))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    cases: Mapped[list[UnderwritingCase]] = relationship(back_populates="entity")


class UnderwritingCase(Base):
    __tablename__ = "underwriting_cases"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    entity_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("msme_entities.id", ondelete="CASCADE"), index=True)
    org_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("organizations.id", ondelete="CASCADE"), index=True, nullable=True)
    created_by: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    bundle_key: Mapped[str | None] = mapped_column(String(80))
    status: Mapped[str] = mapped_column(String(20), default="QUEUED")  # QUEUED RUNNING COMPLETE FAILED
    progress: Mapped[int] = mapped_column(Integer, default=0)
    stage: Mapped[str] = mapped_column(String(80), default="Queued")
    error: Mapped[str | None] = mapped_column(Text)
    requested_amount_inr: Mapped[float] = mapped_column(Numeric(16, 2, asdecimal=False), default=2_000_000)
    storage_path: Mapped[str | None] = mapped_column(String(500))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now, onupdate=_now)
    entity: Mapped[MsmeEntity] = relationship(back_populates="cases")


class IngestedDocument(Base):
    __tablename__ = "ingested_documents"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("underwriting_cases.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(30))  # AA_JSON CSV PDF GSTR1 GSTR3B GSTR2B
    filename: Mapped[str] = mapped_column(String(300))
    sha256: Mapped[str] = mapped_column(String(64))
    integrity_score: Mapped[float | None] = mapped_column(Float)
    forensic_flags: Mapped[list | None] = mapped_column(JSON)
    meta: Mapped[dict | None] = mapped_column(JSON)


class BankTransaction(Base):
    __tablename__ = "bank_transactions"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("underwriting_cases.id", ondelete="CASCADE"), index=True)
    seq: Mapped[int] = mapped_column(Integer)
    txn_id: Mapped[str] = mapped_column(String(60), index=True)
    ts: Mapped[datetime] = mapped_column(DateTime)
    value_date: Mapped[str] = mapped_column(String(10))
    type: Mapped[str] = mapped_column(String(6))
    mode: Mapped[str] = mapped_column(String(10))
    channel: Mapped[str] = mapped_column(String(10))
    amount: Mapped[float] = mapped_column(Numeric(16, 2, asdecimal=False))  # stored exactly to the paisa
    balance: Mapped[float] = mapped_column(Numeric(16, 2, asdecimal=False))
    narration: Mapped[str] = mapped_column(Text)
    reference: Mapped[str] = mapped_column(String(60))
    counterparty: Mapped[str] = mapped_column(String(200))
    category: Mapped[str] = mapped_column(String(40), index=True)
    category_confidence: Mapped[float] = mapped_column(Float)
    category_probs: Mapped[dict] = mapped_column(JSON)
    features: Mapped[dict] = mapped_column(JSON)
    is_circular: Mapped[bool] = mapped_column(Boolean, default=False)
    anomaly_score: Mapped[float | None] = mapped_column(Float)
    gst_invoice_ref: Mapped[str | None] = mapped_column(String(60))


class GstFiling(Base):
    __tablename__ = "gst_filings"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("underwriting_cases.id", ondelete="CASCADE"), index=True)
    return_type: Mapped[str] = mapped_column(String(10))
    period: Mapped[str] = mapped_column(String(6))
    filing_date: Mapped[str | None] = mapped_column(String(10))
    payload: Mapped[dict] = mapped_column(JSON)


class UnderwritingResult(Base):
    __tablename__ = "underwriting_results"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("underwriting_cases.id", ondelete="CASCADE"), unique=True)
    metrics: Mapped[dict] = mapped_column(JSON)
    forecast: Mapped[dict] = mapped_column(JSON)
    shap: Mapped[dict] = mapped_column(JSON)
    graph: Mapped[dict] = mapped_column(JSON)
    anomalies: Mapped[dict] = mapped_column(JSON)
    reconciliation: Mapped[dict] = mapped_column(JSON)
    pdf_forensics: Mapped[dict] = mapped_column(JSON)
    stress_baseline: Mapped[dict] = mapped_column(JSON)
    mc_case: Mapped[dict] = mapped_column(JSON)
    score: Mapped[int] = mapped_column(Integer)
    ews_band: Mapped[str] = mapped_column(String(20))
    model_version: Mapped[str] = mapped_column(String(40))
    trajectory: Mapped[list | None] = mapped_column(JSON)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class CryptographicPassport(Base):
    __tablename__ = "cryptographic_passports"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    case_id: Mapped[uuid.UUID] = mapped_column(ForeignKey("underwriting_cases.id", ondelete="CASCADE"), unique=True)
    merkle_root: Mapped[str] = mapped_column(String(64))
    metrics_hash: Mapped[str] = mapped_column(String(64))
    signature: Mapped[str] = mapped_column(String(128))
    public_key: Mapped[str] = mapped_column(String(64))
    model_version: Mapped[str] = mapped_column(String(40))
    passport: Mapped[dict] = mapped_column(JSON)
    issued_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class AuditEvent(Base):
    """Append-only, hash-chained audit log: each row commits to the previous row's hash."""
    __tablename__ = "audit_events"
    id: Mapped[uuid.UUID] = mapped_column(Uuid, primary_key=True, default=uuid.uuid4)
    seq: Mapped[int] = mapped_column(Integer, unique=True, index=True)
    case_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("underwriting_cases.id", ondelete="SET NULL"), index=True, nullable=True)
    org_id: Mapped[uuid.UUID | None] = mapped_column(ForeignKey("organizations.id", ondelete="SET NULL"), index=True, nullable=True)
    actor: Mapped[str] = mapped_column(String(80))
    role: Mapped[str] = mapped_column(String(20))  # MAKER | CHECKER | SYSTEM
    action: Mapped[str] = mapped_column(String(40))
    payload: Mapped[dict] = mapped_column(JSON)
    prev_hash: Mapped[str] = mapped_column(String(64))
    hash: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
