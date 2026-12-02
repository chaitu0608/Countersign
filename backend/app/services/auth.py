"""Authentication: scrypt password hashes, server-side sessions in an httpOnly cookie, per-organization isolation."""
from __future__ import annotations

import hashlib
import hmac
import os
import secrets
import time
from collections import defaultdict, deque
from datetime import UTC, datetime, timedelta

from fastapi import Cookie, Depends, HTTPException, Request
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from backend.app.db.models import Session, User
from backend.app.db.session import get_session

COOKIE = "ks_session"
SESSION_DAYS = 7
SECURE_COOKIES = os.environ.get("KS_SECURE_COOKIES", "0") == "1"
ROLES = ("ADMIN", "MAKER", "CHECKER")


def hash_password(pw: str) -> str:
    salt = secrets.token_bytes(16)
    dk = hashlib.scrypt(pw.encode(), salt=salt, n=2**14, r=8, p=1, dklen=32)
    return f"scrypt$16384$8$1${salt.hex()}${dk.hex()}"


def check_password(pw: str, stored: str) -> bool:
    try:
        _, n, r, p, salt, dk = stored.split("$")
        got = hashlib.scrypt(pw.encode(), salt=bytes.fromhex(salt), n=int(n), r=int(r), p=int(p), dklen=len(bytes.fromhex(dk)))
        return hmac.compare_digest(got.hex(), dk)
    except (ValueError, TypeError):
        return False


def token_hash(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


async def new_session(s: AsyncSession, user: User) -> str:
    token = secrets.token_urlsafe(32)
    s.add(Session(token_hash=token_hash(token), user_id=user.id, expires_at=datetime.now(UTC) + timedelta(days=SESSION_DAYS)))
    await s.commit()
    return token


def cookie_args() -> dict:
    return {"key": COOKIE, "httponly": True, "samesite": "lax", "secure": SECURE_COOKIES, "max_age": SESSION_DAYS * 86400, "path": "/"}


async def current_user(ks_session: str | None = Cookie(default=None), s: AsyncSession = Depends(get_session)) -> User:
    if not ks_session:
        raise HTTPException(401, "Sign in to continue.")
    row = await s.get(Session, token_hash(ks_session))
    exp = row.expires_at if row else None
    if exp is not None and exp.tzinfo is None:
        exp = exp.replace(tzinfo=UTC)
    if row is None or exp < datetime.now(UTC):
        raise HTTPException(401, "Your session has expired. Sign in again.")
    user = await s.get(User, row.user_id)
    if user is None:
        raise HTTPException(401, "Sign in to continue.")
    return user


async def require_admin(user: User = Depends(current_user)) -> User:
    if user.role != "ADMIN":
        raise HTTPException(403, "Only an admin can do this.")
    return user


async def user_by_email(s: AsyncSession, email: str) -> User | None:
    return (await s.execute(select(User).where(User.email == email.strip().lower()))).scalar_one_or_none()


# ---- simple in-process rate limiter (per client and key); use a shared store when running several API replicas
_hits: dict[str, deque] = defaultdict(deque)


TRUST_PROXY = os.environ.get("KS_TRUST_PROXY", "0") == "1"


def client_ip(request: Request) -> str:
    """Behind Vercel and a hosting proxy every request comes from the proxy; use the original client from
    X-Forwarded-For only when KS_TRUST_PROXY=1 (the deployment sets it, local runs do not)."""
    if TRUST_PROXY:
        fwd = request.headers.get("x-forwarded-for", "")
        if fwd:
            return fwd.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def rate_limit(request: Request, key: str, limit: int, window_s: int) -> None:
    ip = client_ip(request)
    q = _hits[f"{ip}|{key}"]
    now = time.monotonic()
    while q and now - q[0] > window_s:
        q.popleft()
    if len(q) >= limit:
        raise HTTPException(429, f"Too many attempts. Try again in {int(window_s - (now - q[0])) + 1} seconds.")
    q.append(now)
