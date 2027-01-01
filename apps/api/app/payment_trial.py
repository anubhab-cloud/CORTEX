"""Administrator-only simulated checkout; no live key, ledger or entitlements."""

import hmac
import re
from datetime import UTC, datetime
from typing import Literal
from urllib.parse import urlsplit

import httpx
from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel

from .auth import Input, User, admin
from .core import Settings

router = APIRouter(prefix="/payments/test")
API = "https://api.razorpay.com/v1/payment_links"


class TrialOptions(BaseModel):
    enabled: bool
    amount_paise: int | None = None


class TrialAction(Input):
    action: Literal["create", "refresh"]


class TrialResult(BaseModel):
    status: Literal["not_created", "created", "paid", "expired", "cancelled"]
    amount_paise: int
    checkout_url: str | None = None


def enabled(cfg: Settings) -> bool:
    return bool(
        cfg.razorpay_trial_enabled
        and re.fullmatch(r"rzp_test_[A-Za-z0-9]+", cfg.razorpay_test_key_id or "")
        and cfg.razorpay_test_key_secret
        and cfg.razorpay_test_key_secret.get_secret_value().strip()
        and cfg.razorpay_test_amount_paise
    )


@router.get("/options")
def options(request: Request, user: User) -> TrialOptions:
    admin(user)
    cfg = request.app.state.settings
    ready = enabled(cfg)
    return TrialOptions(
        enabled=ready, amount_paise=cfg.razorpay_test_amount_paise if ready else None
    )


def safe_link(url: object) -> str:
    if not isinstance(url, str):
        raise TypeError("Invalid link")
    parsed = urlsplit(url)
    if (
        parsed.scheme != "https"
        or parsed.netloc not in {"rzp.io"}
        or not re.fullmatch(r"/(?:i|l|r)/[a-zA-Z0-9_-]+", parsed.path)
        or parsed.query
        or parsed.fragment
    ):
        raise ValueError("Invalid checkout destination")
    return url


def client(key_id: str, secret: str) -> httpx.Client:
    return httpx.Client(auth=(key_id, secret), timeout=5.0, follow_redirects=False)


def checked(raw: object, reference: str, amount: int) -> TrialResult:
    if (
        not isinstance(raw, dict)
        or raw.get("reference_id") != reference
        or raw.get("currency") != "INR"
        or raw.get("amount") != amount
    ):
        raise ValueError("Provider mismatch")
    status = raw.get("status")
    if status == "paid" and raw.get("amount_paid") == amount:
        return TrialResult(status="paid", amount_paise=amount)
    if status in {"cancelled", "expired"}:
        return TrialResult(status=status, amount_paise=amount)
    if status == "created" and raw.get("amount_paid") == 0:
        return TrialResult(
            status="created",
            amount_paise=amount,
            checkout_url=safe_link(raw.get("short_url")),
        )
    raise ValueError("Unconfirmed status")


@router.post("/checkout")
def checkout(data: TrialAction, request: Request, user: User) -> TrialResult:
    admin(user)
    cfg: Settings = request.app.state.settings
    secret, amount, key_id = (
        cfg.razorpay_test_key_secret,
        cfg.razorpay_test_amount_paise,
        cfg.razorpay_test_key_id,
    )
    if not enabled(cfg) or not secret or not amount or not key_id:
        raise HTTPException(503)
    key = secret.get_secret_value()
    # One provider-unique reference per admin/amount/UTC day. No student identifiers
    # or contact details leave CORTEX. A timed-out create is recovered by lookup.
    token = f"cortex:payment-trial:{user.id}:{datetime.now(UTC).date()}:{amount}"
    reference = "cx_" + hmac.digest(key.encode(), token.encode(), "sha256").hex()[:32]
    try:
        with client(key_id, key) as gateway:
            lookup = gateway.get(API, params={"reference_id": reference})
            lookup.raise_for_status()
            links = lookup.json().get("payment_links")
            if not isinstance(links, list) or len(links) > 1:
                raise ValueError("Unexpected lookup")
            if links:
                return checked(links[0], reference, amount)
            if data.action == "refresh":
                return TrialResult(status="not_created", amount_paise=amount)
            created = gateway.post(
                API,
                json={
                    "amount": amount,
                    "currency": "INR",
                    "reference_id": reference,
                    "description": "CORTEX sandbox checkout - no real charge",
                    "accept_partial": False,
                    "notify": {"sms": False, "email": False},
                    "reminder_enable": False,
                },
            )
            created.raise_for_status()
            return checked(created.json(), reference, amount)
    except (httpx.HTTPError, ValueError, TypeError, AttributeError):
        raise HTTPException(502) from None
