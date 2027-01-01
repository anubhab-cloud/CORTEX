"""Local accounts with opaque sessions and rotating offline recovery codes."""

import base64
import hashlib
import re
import secrets
import time
from collections import deque
from collections.abc import Iterator
from threading import Lock, Semaphore
from typing import Annotated, Literal
from urllib.parse import urlencode
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from fastapi.responses import RedirectResponse
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import Connection, text
from sqlalchemy.exc import SQLAlchemyError

from .auth_providers import (
    ProviderUnavailable,
    exchange_google,
    send_password_reset,
    send_verification,
)
from .core import Settings

router = APIRouter(prefix="/auth")
cookie = "cortex_session"
lifetime = 7 * 86400
attempts: dict[str, deque[float]] = {}
lock = Lock()
slots = Semaphore(2)


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", hide_input_in_errors=True)


class Credentials(Input):
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
    password: str = Field(min_length=15, max_length=256)

    @field_validator("email", mode="before")
    @classmethod
    def normalize(cls, value: object) -> object:
        return value.strip().lower() if isinstance(value, str) else value


class Recovery(Credentials):
    code: str = Field(min_length=20, max_length=128)


class Ticket(BaseModel):
    recovery_code: str | None = None
    verification_delivery: Literal["sent", "pending", "unavailable"] | None = None


class AuthOptions(BaseModel):
    google: bool
    email_verification: bool
    email_reset: bool = False


class ResetRequest(Input):
    email: str = Field(max_length=254, pattern=r"^[^@\s]+@[^@\s]+\.[^@\s]+$")

    @field_validator("email", mode="before")
    @classmethod
    def normalize(cls, value: object) -> object:
        return value.strip().lower() if isinstance(value, str) else value


class ResetRequested(BaseModel):
    status: Literal["accepted"] = "accepted"


class ResetConfirmation(Input):
    token: str = Field(min_length=43, max_length=43, pattern=r"^[A-Za-z0-9_-]+$")
    password: str = Field(min_length=15, max_length=256)


class ResetResult(BaseModel):
    status: Literal["reset", "invalid"]
    recovery_code: str | None = None


class Verification(Input):
    token: str = Field(min_length=43, max_length=43, pattern=r"^[A-Za-z0-9_-]+$")


class VerificationDelivery(BaseModel):
    status: Literal["sent", "pending", "unavailable", "verified"]


class GoogleStart(BaseModel):
    url: str


class Account(BaseModel):
    id: UUID
    email: str
    role: Literal["student", "admin"]
    email_verified: bool = False
    email_verification_required: bool = False


def database(request: Request) -> Iterator[Connection]:
    if request.app.state.db is None:
        raise HTTPException(503)
    with request.app.state.db.begin() as db:
        yield db


DB = Annotated[Connection, Depends(database, scope="function")]


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def configuration(request: Request) -> Settings:
    cfg: Settings = request.app.state.settings
    return cfg


def reset_tables_ready(db: Connection) -> bool:
    # Staging may have credentials before migration 0017 is applied. Catalog
    # queries return false instead of triggering a missing-table SQL error.
    return bool(
        db.scalar(
            text("""SELECT
      to_regclass('auth_reset_challenges') IS NOT NULL
      AND to_regclass('auth_reset_attempts') IS NOT NULL""")
        )
    )


def reset_available(request: Request, db: Connection) -> bool:
    return configuration(request).email_reset_ready and reset_tables_ready(db)


def ownership_available(request: Request, db: Connection) -> bool:
    # Mandatory verification stays strict even when optional recovery is staged.
    return configuration(request).email_verification_enabled or reset_available(
        request, db
    )


def session_account(request: Request, db: DB) -> Account:
    cfg = configuration(request)
    # The provider-disabled preview remains compatible with revision 0014.
    verified = (
        ",email_verified_at IS NOT NULL AS email_verified"
        if cfg.google_enabled or ownership_available(request, db)
        else ""
    )
    record = (
        db.execute(
            text(f"""SELECT id,email,role{verified} FROM sessions JOIN users ON owner_id=id
    WHERE digest=:token AND expires_at>now()"""),
            {"token": digest(request.cookies.get(cookie, ""))},
        )
        .mappings()
        .first()
    )
    if not record or request.headers.get("x-account", str(record.id)) != str(record.id):
        raise HTTPException(401)
    account = Account.model_validate(record)
    account.email_verification_required = (
        cfg.email_verification_enabled and not account.email_verified
    )
    return account


Session = Annotated[Account, Depends(session_account, scope="function")]


def current(account: Session) -> Account:
    if account.email_verification_required:
        raise HTTPException(403)
    return account


User = Annotated[Account, Depends(current, scope="function")]


def derive(password: str, salt: str) -> str:
    with slots:
        return (
            salt
            + "."
            + hashlib.scrypt(
                password.encode(),
                salt=bytes.fromhex(salt),
                n=2**17,
                r=8,
                p=1,
                maxmem=192 * 1024**2,
            ).hex()
        )


def throttle(request: Request) -> None:
    key = request.client.host if request.client else "unknown"
    with lock:
        now = time.monotonic()
        if len(attempts) > 1024:
            stale = [ip for ip, dq in attempts.items() if not dq or dq[-1] < now - 60]
            for ip in stale:
                del attempts[ip]
        hits = attempts.setdefault(key, deque())
        while hits and hits[0] < now - 60:
            hits.popleft()
        if len(hits) >= 30:
            raise HTTPException(429)
        hits.append(now)


def issue(request: Request, response: Response, db: Connection, uid: UUID) -> None:
    token = secrets.token_urlsafe(32)
    db.execute(text("DELETE FROM sessions WHERE expires_at<=now()"))
    db.execute(
        text(
            "INSERT INTO sessions(digest,owner_id,expires_at) VALUES(:d,:u,now()+:ttl*interval '1 second')"
        ),
        {"u": uid, "d": digest(token), "ttl": lifetime},
    )
    response.set_cookie(
        cookie,
        token,
        max_age=lifetime,
        httponly=True,
        samesite="strict",
        secure=request.app.state.settings.app_env == "production",
        path="/api/v1",
    )


@router.post("/register", status_code=201)
def register(data: Credentials, request: Request, response: Response, db: DB) -> Ticket:
    throttle(request)
    code = secrets.token_urlsafe(24)
    uid = db.scalar(
        text("""INSERT INTO users(email,password_hash,recovery_hash)
    VALUES(:email,:pw,:code) ON CONFLICT DO NOTHING RETURNING id"""),
        {
            "email": data.email,
            "pw": derive(data.password, secrets.token_hex(16)),
            "code": digest(code),
        },
    )
    if not uid:
        raise HTTPException(409)
    issue(request, response, db, uid)
    delivery = None
    if configuration(request).email_verification_enabled:
        delivery = deliver_verification(request, db, uid, data.email)
    return Ticket(recovery_code=code, verification_delivery=delivery)


@router.post("/login")
def login(data: Credentials, request: Request, response: Response, db: DB) -> Ticket:
    throttle(request)
    row = db.execute(
        text("SELECT id,password_hash FROM users WHERE email=:email FOR UPDATE"),
        {"email": data.email},
    ).first()
    saved = row.password_hash if row else secrets.token_hex(16)
    actual = derive(data.password, saved.split(".")[0])
    if not secrets.compare_digest(actual, saved) or not row:
        raise HTTPException(401)
    issue(request, response, db, row.id)
    return Ticket()


@router.post("/recover")
def recover(data: Recovery, request: Request, response: Response, db: DB) -> Ticket:
    throttle(request)
    code = secrets.token_urlsafe(24)
    uid = db.scalar(
        text("""UPDATE users SET password_hash=:pw,recovery_hash=:new
    WHERE email=:email AND recovery_hash=:old RETURNING id"""),
        {
            "email": data.email,
            "pw": derive(data.password, secrets.token_hex(16)),
            "old": digest(data.code),
            "new": digest(code),
        },
    )
    if not uid:
        raise HTTPException(401)
    db.execute(text("DELETE FROM sessions WHERE owner_id=:u"), {"u": uid})
    issue(request, response, db, uid)
    return Ticket(recovery_code=code)


@router.post("/logout", status_code=204)
def logout(request: Request, response: Response, db: DB) -> None:
    db.execute(
        text("DELETE FROM sessions WHERE digest=:d"),
        {"d": digest(request.cookies.get(cookie, ""))},
    )
    response.delete_cookie(cookie, path="/api/v1")


@router.get("/me")
def me(user: Session) -> Account:
    return user


@router.get("/admin")
def admin(user: User) -> Account:
    if user.role != "admin":
        raise HTTPException(403)
    return user


@router.get("/options")
def options(request: Request) -> AuthOptions:
    cfg = configuration(request)
    available = False
    if cfg.email_reset_ready and request.app.state.db is not None:
        try:
            with request.app.state.db.connect() as db:
                available = reset_tables_ready(db)
        except SQLAlchemyError:
            # Optional recovery is unavailable if the database cannot qualify it.
            pass
    return AuthOptions(
        google=cfg.google_enabled,
        email_verification=cfg.email_verification_enabled,
        email_reset=available,
    )


def reserve_reset(db: Connection, request: Request, kind: str, subject: str) -> bool:
    # Independent durable budgets for requested and confirmed resets; count
    # nonexistent addresses/tokens as well so a response cannot identify users.
    if not db.scalar(text("SELECT pg_try_advisory_xact_lock(912841103)")):
        return False
    db.execute(
        text(
            "DELETE FROM auth_reset_attempts WHERE created_at < now()-interval '1 hour'"
        )
    )
    params = {
        "kind": kind,
        "subject": digest(subject),
        "ip": digest(request.client.host if request.client else "unknown"),
    }
    counts = db.execute(
        text("""SELECT count(*) AS total,
        count(*) FILTER (WHERE subject_digest=:subject) AS target,
        count(*) FILTER (WHERE ip_digest=:ip) AS ip,
        count(*) FILTER (WHERE subject_digest=:subject AND created_at>now()-interval '1 minute') AS recent
        FROM auth_reset_attempts WHERE kind=:kind"""),
        params,
    ).one()
    limit = configuration(request).reset_hourly_limit if kind == "request" else 200
    if (
        counts.total >= limit
        or counts.ip >= (10 if kind == "request" else 30)
        or counts.target >= 5
        or (kind == "request" and counts.recent)
    ):
        return False
    db.execute(
        text("""INSERT INTO auth_reset_attempts(kind,subject_digest,ip_digest)
        VALUES(:kind,:subject,:ip)"""),
        params,
    )
    return True


def pad_reset_response(started: float) -> None:
    time.sleep(max(0.0, 5.25 - (time.monotonic() - started)))


@router.post("/reset/request", status_code=202)
def request_password_reset(data: ResetRequest, request: Request) -> ResetRequested:
    cfg = configuration(request)
    if not cfg.email_reset_ready or request.app.state.db is None:
        raise HTTPException(503)
    started = time.monotonic()
    token = None
    # Commit reservation and challenge before calling the provider. The
    # database lock does not span network latency or the uniform response delay.
    with request.app.state.db.begin() as db:
        if not reset_available(request, db):
            raise HTTPException(503)
        if not reserve_reset(db, request, "request", data.email):
            return ResetRequested()
        db.execute(text("DELETE FROM auth_reset_challenges WHERE expires_at<=now()"))
        row = db.execute(
            text("""SELECT id,password_hash,recovery_hash FROM users
          WHERE email=:email AND email_verified_at IS NOT NULL AND google_subject IS NULL FOR UPDATE"""),
            {"email": data.email},
        ).first()
        if row:
            token = secrets.token_urlsafe(32)
            db.execute(
                text("""INSERT INTO auth_reset_challenges(owner_id,token_digest,credential_digest,expires_at)
                VALUES(:uid,:token,:credential,now()+interval '20 minutes')
                ON CONFLICT(owner_id) DO UPDATE SET token_digest=excluded.token_digest,
                    credential_digest=excluded.credential_digest,expires_at=excluded.expires_at"""),
                {
                    "uid": row.id,
                    "token": digest(token),
                    "credential": digest(row.password_hash + ":" + row.recovery_hash),
                },
            )
    if token:
        try:
            send_password_reset(cfg, data.email, token)
        except ProviderUnavailable:
            pass
    # Match normal provider time (the transport is bounded to 5 seconds)
    # for known, unknown and unverified accounts. The response never reports
    # an account match or delivery result.
    pad_reset_response(started)
    return ResetRequested()


@router.post("/reset/confirm")
def confirm_password_reset(
    data: ResetConfirmation, request: Request, response: Response, db: DB
) -> ResetResult:
    if not reset_available(request, db):
        raise HTTPException(503)
    if not reserve_reset(db, request, "confirm", data.token):
        return ResetResult(status="invalid")
    row = db.execute(
        text("""SELECT u.id,u.password_hash,u.recovery_hash,c.credential_digest
        FROM auth_reset_challenges c JOIN users u ON u.id=c.owner_id
        WHERE c.token_digest=:digest AND c.expires_at>now() AND u.google_subject IS NULL
        AND u.email_verified_at IS NOT NULL FOR UPDATE OF u,c"""),
        {"digest": digest(data.token)},
    ).first()
    if not row or not secrets.compare_digest(
        row.credential_digest, digest(row.password_hash + ":" + row.recovery_hash)
    ):
        return ResetResult(status="invalid")
    code = secrets.token_urlsafe(24)
    db.execute(
        text(
            """UPDATE users SET password_hash=:pw,recovery_hash=:code WHERE id=:uid"""
        ),
        {
            "pw": derive(data.password, secrets.token_hex(16)),
            "code": digest(code),
            "uid": row.id,
        },
    )
    db.execute(
        text("DELETE FROM auth_reset_challenges WHERE owner_id=:uid"), {"uid": row.id}
    )
    db.execute(text("DELETE FROM sessions WHERE owner_id=:uid"), {"uid": row.id})
    issue(request, response, db, row.id)
    return ResetResult(status="reset", recovery_code=code)


def deliver_verification(
    request: Request, db: Connection, uid: UUID, email: str
) -> Literal["sent", "pending", "unavailable"]:
    cfg = configuration(request)
    # Serialized budget and per-account limits work across serverless instances.
    # Keep the lock through token creation so simultaneous requests cannot rotate it.
    if not db.scalar(text("SELECT pg_try_advisory_xact_lock(912841102)")):
        return "pending"
    db.execute(
        text("DELETE FROM auth_email_attempts WHERE created_at<now()-interval '1 hour'")
    )
    if (
        db.scalar(text("SELECT count(*) FROM auth_email_attempts"))
        >= cfg.verification_hourly_limit
    ):
        return "pending"
    if db.scalar(
        text("SELECT count(*) FROM auth_email_attempts WHERE owner_id=:uid"),
        {"uid": uid},
    ) >= 5 or db.scalar(
        text("""SELECT EXISTS(SELECT 1 FROM auth_email_attempts
        WHERE owner_id=:uid AND created_at>now()-interval '1 minute')"""),
        {"uid": uid},
    ):
        return "pending"
    token = secrets.token_urlsafe(32)
    db.execute(
        text("INSERT INTO auth_email_attempts(owner_id) VALUES(:uid)"), {"uid": uid}
    )
    db.execute(
        text("""INSERT INTO auth_email_challenges(owner_id,token_digest,expires_at)
        VALUES(:uid,:digest,now()+interval '30 minutes')
        ON CONFLICT(owner_id) DO UPDATE SET token_digest=excluded.token_digest,
        created_at=now(),expires_at=excluded.expires_at"""),
        {"uid": uid, "digest": digest(token)},
    )
    try:
        send_verification(cfg, email, token)
    except ProviderUnavailable:
        return "unavailable"
    return "sent"


@router.post("/email/resend")
def resend_email(request: Request, user: Session, db: DB) -> VerificationDelivery:
    if not ownership_available(request, db):
        raise HTTPException(503)
    if user.email_verified:
        return VerificationDelivery(status="verified")
    throttle(request)
    delivery = deliver_verification(request, db, user.id, user.email)
    return VerificationDelivery(status=delivery)


@router.post("/email/verify")
def verify_email(
    data: Verification, request: Request, user: Session, db: DB
) -> Account:
    if not ownership_available(request, db):
        raise HTTPException(503)
    throttle(request)
    # A mail scanner or another account cannot complete verification. The
    # recipient must also possess the signed-in session for the intended user.
    consumed = db.scalar(
        text("""DELETE FROM auth_email_challenges WHERE owner_id=:uid
        AND token_digest=:digest AND expires_at>now() RETURNING owner_id"""),
        {"uid": user.id, "digest": digest(data.token)},
    )
    if not consumed:
        raise HTTPException(400)
    db.execute(
        text("UPDATE users SET email_verified_at=now() WHERE id=:uid"), {"uid": user.id}
    )
    user.email_verified = True
    user.email_verification_required = False
    return user


oauth_cookie = "cortex_google_flow"
oauth_path = "/api/v1/auth/google"


@router.post("/google/start")
def google_start(request: Request, response: Response, db: DB) -> GoogleStart:
    cfg = configuration(request)
    if not cfg.google_enabled:
        raise HTTPException(503)
    throttle(request)
    state, browser, nonce = (secrets.token_urlsafe(32) for _ in range(3))
    verifier = secrets.token_urlsafe(48)
    challenge = (
        base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest())
        .decode()
        .rstrip("=")
    )
    db.execute(text("DELETE FROM auth_google_flows WHERE expires_at<=now()"))
    db.execute(
        text("""INSERT INTO auth_google_flows(state_digest,browser_digest,verifier,nonce,expires_at)
        VALUES(:state,:browser,:verifier,:nonce,now()+interval '10 minutes')"""),
        {
            "state": digest(state),
            "browser": digest(browser),
            "verifier": verifier,
            "nonce": nonce,
        },
    )
    response.set_cookie(
        oauth_cookie,
        browser,
        max_age=600,
        httponly=True,
        samesite="lax",
        secure=cfg.app_env == "production",
        path=oauth_path,
    )
    query = urlencode(
        {
            "client_id": cfg.google_client_id,
            "redirect_uri": cfg.google_redirect_uri,
            "response_type": "code",
            "scope": "openid email",
            "state": state,
            "nonce": nonce,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
            "prompt": "select_account",
        }
    )
    return GoogleStart(url="https://accounts.google.com/o/oauth2/v2/auth?" + query)


def oauth_redirect(cfg: Settings, error: str | None = None) -> RedirectResponse:
    url = str(cfg.auth_public_origin) + "/workspace"
    if error:
        url += "?" + urlencode({"auth_error": error})
    response = RedirectResponse(url, status_code=303)
    response.delete_cookie(
        oauth_cookie,
        path=oauth_path,
        httponly=True,
        samesite="lax",
        secure=cfg.app_env == "production",
    )
    return response


@router.get("/google/callback", include_in_schema=False)
def google_callback(
    request: Request, db: DB, state: str = "", code: str = "", error: str = ""
) -> RedirectResponse:
    cfg = configuration(request)
    if not cfg.google_enabled:
        raise HTTPException(503)
    if len(state) != 43 or len(code) > 4096:
        return oauth_redirect(cfg, "invalid")
    # Consume an authenticated browser-bound flow only once; even on cancellation
    # or provider failure, return (rather than raise) so consumption commits.
    flow = db.execute(
        text("""DELETE FROM auth_google_flows
        WHERE state_digest=:state AND browser_digest=:browser AND expires_at>now()
        RETURNING verifier,nonce"""),
        {
            "state": digest(state),
            "browser": digest(request.cookies.get(oauth_cookie, "")),
        },
    ).first()
    if not flow or error or not code:
        return oauth_redirect(cfg, "cancelled" if flow and error else "invalid")
    try:
        claims = exchange_google(cfg, code, flow.verifier)
    except ProviderUnavailable:
        return oauth_redirect(cfg, "provider")
    email, subject = claims.get("email"), claims.get("sub")
    nonce = claims.get("nonce")
    if (
        not isinstance(nonce, str)
        or not secrets.compare_digest(nonce, flow.nonce)
        or not isinstance(subject, str)
        or not subject
        or len(subject) > 255
        or not isinstance(email, str)
        or len(email) > 254
        or not re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", email)
        or claims.get("email_verified") is not True
        or claims.get("azp", cfg.google_client_id) != cfg.google_client_id
    ):
        return oauth_redirect(cfg, "invalid")
    email = email.strip().lower()
    # Google attests ongoing ownership only for Gmail or hosted Workspace
    # addresses. Other email domains must use our own verification when enabled.
    hd = claims.get("hd")
    authoritative_email = email.endswith("@gmail.com") or (
        isinstance(hd, str) and bool(hd)
    )
    uid = db.scalar(
        text("SELECT id FROM users WHERE google_subject=:sub"), {"sub": subject}
    )
    if uid is None:
        # Never merge identities merely because their emails match. Existing
        # password accounts continue to sign in using their existing credentials.
        uid = db.scalar(
            text("""INSERT INTO users(email,password_hash,recovery_hash,google_subject,email_verified_at)
            VALUES(:email,:pw,:recovery,:sub,CASE WHEN :verified THEN now() ELSE NULL END)
            ON CONFLICT DO NOTHING RETURNING id"""),
            {
                "email": email,
                "pw": secrets.token_hex(16) + ".disabled",
                "recovery": digest(secrets.token_urlsafe(32)),
                "sub": subject,
                "verified": authoritative_email,
            },
        )
        if (
            uid is not None
            and cfg.email_verification_enabled
            and not authoritative_email
        ):
            deliver_verification(request, db, uid, email)
        if uid is None:
            # An identical Google identity may have concurrently registered.
            uid = db.scalar(
                text("SELECT id FROM users WHERE google_subject=:sub"), {"sub": subject}
            )
        if uid is None:
            return oauth_redirect(cfg, "existing")
    response = oauth_redirect(cfg)
    issue(request, response, db, uid)
    return response
