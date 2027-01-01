"""Bounded fixed-window request budgets shared by every API instance.

The short independent PostgreSQL transaction commits the reservation even when
an endpoint fails, rolls back, streams its response or calls a remote provider.
Provider cost, token and daily quotas remain independent of these request caps.
"""

from dataclasses import dataclass
from hashlib import sha256
from ipaddress import ip_address, ip_network
from random import random
from uuid import UUID

from fastapi import Request
from sqlalchemy import Connection, text

from .core import Settings


@dataclass(frozen=True)
class Budget:
    name: str
    limit: int
    seconds: int = 60


# Shared-IP limits permit a classroom/NAT to sign in together. Auth attempts
# cannot escape the IP bucket by supplying a session or a fresh OAuth state.
AUTH = {
    "register": (Budget("register", 180), Budget("register-hour", 1200, 3600)),
    "login": (Budget("login", 180), Budget("login-hour", 1200, 3600)),
    "recover": (Budget("recover", 60), Budget("recover-hour", 240, 3600)),
    "google/start": (
        Budget("google-start", 180),
        Budget("google-start-hour", 1200, 3600),
    ),
    "google/callback": (
        Budget("google-callback", 240),
        Budget("google-callback-hour", 1600, 3600),
    ),
    "reset/request": (Budget("reset-request", 60),),
    "reset/confirm": (Budget("reset-confirm", 60),),
}

# Independently limit each target, across IPs, to deter distributed guessing.
TARGETS = {"register": 10, "login": 12, "recover": 6}


def normalized_ip(value: str) -> str | None:
    try:
        address = ip_address(value.strip())
    except ValueError:
        return None
    # IPv6 privacy addresses can rotate inside a single /64.
    if address.version == 6:
        return str(ip_network(f"{address}/64", strict=False))
    return str(address)


def client_key(request: Request, settings: Settings) -> str:
    # Only trust this platform-owned header inside a hosted Vercel function.
    # Arbitrary forwarding headers on a normal/local FastAPI server are ignored.
    if settings.hosted_services:
        forwarded = normalized_ip(request.headers.get("x-vercel-forwarded-for", ""))
        if forwarded:
            return forwarded
    peer = normalized_ip(request.client.host) if request.client else None
    return peer or "unknown"


def scope(path: str) -> str | None:
    prefix = "/api/v1/"
    if not path.startswith(prefix):
        return None
    route = path[len(prefix) :].rstrip("/")
    # Public, lightweight probes must remain available during database failure.
    if route in {"health", "ready", "system/status", "auth/options"}:
        return None
    return route


def groups(
    route: str, method: str, authenticated: bool, chat_requests_per_minute: int = 30
) -> tuple[Budget, ...]:
    if route.startswith("auth/") and route[5:] in AUTH:
        return AUTH[route[5:]]
    if not authenticated:
        return (
            (Budget("public-read", 1200),)
            if method in {"GET", "HEAD"}
            else (Budget("public-write", 180),)
        )
    if method in {"GET", "HEAD"}:
        return (Budget("account-read", 600),)
    if route in {"chat", "chat/stream"}:
        return (Budget("chat", max(30, chat_requests_per_minute)),)
    if route.startswith(("notes/ocr", "ocr/")) or "ocr" in route.split("/"):
        return (Budget("ocr", 12), Budget("ocr-hour", 120, 3600))
    if route in {"vision/analyze", "handwriting/preview", "live/session"}:
        return (Budget("provider", 20), Budget("provider-hour", 160, 3600))
    if route in {"documents", "documents/text"}:
        return (
            Budget("document-import", 40),
            Budget("document-import-hour", 240, 3600),
        )
    if route.endswith("/checkout"):
        return (Budget("checkout", 15),)
    return (Budget("account-write", 180),)


def key_for(kind: str, identity: str, name: str) -> str:
    # Store only bounded pseudonymous keys, not source IPs, emails, or tokens.
    return f"{name}:{sha256((kind + ':' + identity).encode()).hexdigest()}"


def reserve(db: Connection, key: str, budget: Budget, now: int) -> int:
    start = now - now % budget.seconds
    retry = budget.seconds - now % budget.seconds
    # Atomic upsert under the unique key. A saturated row does not grow or wrap.
    hit = db.scalar(
        text("""
INSERT INTO api_rate_limits(bucket,window_start,hits,expires_at)
VALUES(:bucket,:start,1,to_timestamp(:expires))
ON CONFLICT(bucket,window_start) DO UPDATE SET hits=api_rate_limits.hits+1
WHERE api_rate_limits.hits < :limit RETURNING hits
"""),
        {
            "bucket": key,
            "start": start,
            "expires": start + budget.seconds,
            "limit": budget.limit,
        },
    )
    return retry if hit is None else 0


def session_owner(db: Connection, request: Request) -> UUID | None:
    token = request.cookies.get("cortex_session", "")
    if len(token) != 43:
        return None
    owner: UUID | None = db.scalar(
        text("SELECT owner_id FROM sessions WHERE digest=:token AND expires_at>now()"),
        {"token": sha256(token.encode()).hexdigest()},
    )
    # Never trust an unauthenticated X-Account header as the rate-limit owner.
    return owner


def reserve_request(request: Request, route: str, target: str | None) -> int:
    """Return zero if admitted, or seconds before the rejected bucket resets."""
    settings: Settings = request.app.state.settings
    engine = request.app.state.db
    if engine is None:
        # Unconfigured dev/test endpoints retain their original behavior.
        # Production configuration requires DATABASE_URL.
        return 0
    ip = client_key(request, settings)
    with engine.begin() as db:
        now = int(
            db.scalar(text("SELECT floor(extract(epoch FROM clock_timestamp()))"))
        )
        auth = route.startswith("auth/") and route[5:] in AUTH
        owner = None if auth else session_owner(db, request)
        identities = [("account", str(owner))] if owner is not None else [("ip", ip)]
        rules = [
            (key_for(kind, identity, budget.name), budget)
            for kind, identity in identities
            for budget in groups(
                route,
                request.method,
                owner is not None,
                settings.ai_requests_per_minute,
            )
        ]
        if target and auth and route[5:] in TARGETS:
            budget = Budget("target-" + route[5:], TARGETS[route[5:]])
            rules.append((key_for("target", target, budget.name), budget))
        for key, budget in rules:
            if retry := reserve(db, key, budget, now):
                return retry
        # Bounded, occasional cleanup; independent of request shape and safe
        # under concurrency. Expired buckets never influence new windows.
        if random() < 0.02 and db.scalar(
            text("SELECT pg_try_advisory_xact_lock(742903481)")
        ):
            db.execute(
                text("""DELETE FROM api_rate_limits WHERE (bucket,window_start) IN
              (SELECT bucket,window_start FROM api_rate_limits WHERE expires_at<now()
               ORDER BY expires_at LIMIT 1000)""")
            )
    return 0
