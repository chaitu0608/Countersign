from __future__ import annotations

from pydantic import BaseModel, Field


class StressRequest(BaseModel):
    buyer_churn_pct: float = Field(0, ge=0, le=100)
    receivable_delay_days: float = Field(0, ge=0, le=180)
    rate_shock_bps: float = Field(0, ge=0, le=1000)
    requested_amount_inr: float | None = Field(None, gt=0, le=50_000_000)


class VerifyRequest(BaseModel):
    passport: dict
    transactions: list[dict] | None = None
    gst_summaries: list[dict] | None = None
    metrics: dict | None = None


class DemoRequest(BaseModel):
    requested_amount_inr: float = Field(2_000_000, gt=0, le=50_000_000)


class DecisionRequest(BaseModel):
    actor: str = Field(..., min_length=1, max_length=80)
    role: str = Field(..., pattern="^(MAKER|CHECKER)$")
    action: str = Field(..., pattern="^(RECOMMEND_APPROVE|RECOMMEND_DECLINE|REFER|APPROVE|REJECT_RECOMMENDATION)$")
    amount_inr: float | None = Field(None, gt=0, le=50_000_000)
    reason: str = Field("", max_length=1000)
