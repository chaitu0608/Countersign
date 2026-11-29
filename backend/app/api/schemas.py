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
    action: str = Field(..., pattern="^(RECOMMEND_APPROVE|RECOMMEND_DECLINE|REFER|APPROVE|REJECT_RECOMMENDATION)$")
    amount_inr: float | None = Field(None, gt=0, le=50_000_000)
    reason: str = Field("", max_length=1000)


class SignupRequest(BaseModel):
    org_name: str = Field(..., min_length=2, max_length=120)
    name: str = Field(..., min_length=1, max_length=80)
    email: str = Field(..., pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    password: str = Field(..., min_length=10, max_length=200)


class LoginRequest(BaseModel):
    email: str = Field(..., max_length=254)
    password: str = Field(..., max_length=200)


class InviteRequest(BaseModel):
    name: str = Field(..., min_length=1, max_length=80)
    email: str = Field(..., pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$", max_length=254)
    role: str = Field(..., pattern="^(ADMIN|MAKER|CHECKER)$")
    password: str = Field(..., min_length=10, max_length=200)
