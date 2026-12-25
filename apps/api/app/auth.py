"""Local accounts with opaque sessions and rotating offline recovery codes."""

import hashlib
import secrets
import time
from collections import deque
from collections.abc import Iterator
from threading import Lock, Semaphore
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from pydantic import BaseModel, ConfigDict, Field, field_validator
from sqlalchemy import Connection, text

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


class Account(BaseModel):
    id: UUID
    email: str
    role: Literal["student", "admin"]


def database(request: Request) -> Iterator[Connection]:
    if request.app.state.db is None:
        raise HTTPException(503)
    with request.app.state.db.begin() as db:
        yield db


DB = Annotated[Connection, Depends(database, scope="function")]


def digest(token: str) -> str:
    return hashlib.sha256(token.encode()).hexdigest()


def current(request: Request, db: DB) -> Account:
    record = (
        db.execute(
            text("""SELECT id,email,role FROM sessions JOIN users ON owner_id=id
    WHERE digest=:token AND expires_at>now()"""),
            {"token": digest(request.cookies.get(cookie, ""))},
        )
        .mappings()
        .first()
    )
    if not record or request.headers.get("x-account", str(record.id)) != str(record.id):
        raise HTTPException(401)
    return Account.model_validate(record)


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
            stale = [
                ip for ip, dq in attempts.items() if not dq or dq[-1] < now - 60
            ]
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
    return Ticket(recovery_code=code)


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
def me(user: User) -> Account:
    return user


@router.get("/admin")
def admin(user: User) -> Account:
    if user.role != "admin":
        raise HTTPException(403)
    return user
