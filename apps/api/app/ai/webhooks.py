"""Opt-in operator webhook. Send lifecycle metadata only, never chat contents."""

import hashlib
import hmac
import json
import logging
from collections.abc import Callable
from dataclasses import dataclass
from datetime import UTC, datetime
from time import time
from urllib.error import HTTPError, URLError
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener
from uuid import UUID

import anyio
from sqlalchemy import Connection, Engine, text

from ..core import Settings

MAX_ATTEMPTS = 5
logger = logging.getLogger(__name__)


@dataclass(frozen=True)
class Delivery:
    id: UUID
    event: str
    created_at: datetime
    attempts: int


def enqueue(db: Connection, run_id: UUID, event: str, enabled: bool) -> None:
    if enabled:
        db.execute(
            text(
                "INSERT INTO chat_webhooks(run_id,event) VALUES(:r,:e) ON CONFLICT(run_id) DO NOTHING"
            ),
            {"r": run_id, "e": event},
        )


def payload(delivery: Delivery) -> bytes:
    return json.dumps(
        {
            "version": 1,
            "id": str(delivery.id),
            "event": delivery.event,
            "occurred_at": delivery.created_at.astimezone(UTC).isoformat(),
        },
        separators=(",", ":"),
    ).encode()


def signature(secret: str, timestamp: str, body: bytes) -> str:
    return (
        "v1="
        + hmac.new(
            secret.encode(), timestamp.encode() + b"." + body, hashlib.sha256
        ).hexdigest()
    )


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(
        self,
        req: Request,
        fp: object,
        code: int,
        msg: str,
        headers: object,
        newurl: str,
    ) -> Request | None:
        return None


def transmit(url: str, body: bytes, headers: dict[str, str]) -> int:
    # Never forward signed messages to redirect targets or environment proxies.
    opener = build_opener(NoRedirect(), ProxyHandler({}))
    try:
        with opener.open(
            Request(url, data=body, headers=headers, method="POST"), timeout=5
        ) as response:
            return int(response.status)
    except HTTPError as error:
        error.close()
        return error.code
    except (OSError, URLError, TimeoutError):
        return 0


def dispatch_one(
    engine: Engine,
    cfg: Settings,
    send: Callable[[str, bytes, dict[str, str]], int] = transmit,
) -> bool:
    """Claim one event with a lease; network calls never hold database locks."""
    if (
        not cfg.chat_webhook_enabled
        or not cfg.chat_webhook_url
        or not cfg.chat_webhook_secret
    ):
        return False
    with engine.begin() as db:
        # A crash on the final attempt leaves a lease, not an infinite retry.
        db.execute(
            text(
                "UPDATE chat_webhooks SET state='failed' WHERE state='pending' AND attempts>=5 AND next_attempt<=now()"
            )
        )
        db.execute(
            text("DELETE FROM chat_webhooks WHERE created_at<now()-interval '7 days'")
        )
        row = (
            db.execute(
                text("""UPDATE chat_webhooks SET attempts=attempts+1,next_attempt=now()+interval '2 minutes'
            WHERE id=(SELECT id FROM chat_webhooks WHERE state='pending' AND attempts<5 AND next_attempt<=now()
                ORDER BY next_attempt,id LIMIT 1 FOR UPDATE SKIP LOCKED)
            RETURNING id,event,created_at,attempts""")
            )
            .mappings()
            .first()
        )
        if not row:
            return False
        delivery = Delivery(**row)
    raw = payload(delivery)
    timestamp = str(int(time()))
    try:
        status = send(
            str(cfg.chat_webhook_url),
            raw,
            {
                "Content-Type": "application/json",
                "X-Cortex-Delivery": str(delivery.id),
                "X-Cortex-Timestamp": timestamp,
                "X-Cortex-Signature": signature(
                    cfg.chat_webhook_secret.get_secret_value(), timestamp, raw
                ),
            },
        )
    except Exception:  # noqa: BLE001 - receiver failure must never escape to a chat
        status = 0
    success = 200 <= status < 300
    retry = status in {0, 408, 429} or 500 <= status < 600
    state = (
        "delivered"
        if success
        else ("pending" if retry and delivery.attempts < MAX_ATTEMPTS else "failed")
    )
    delay = min(600, 10 * 2 ** (delivery.attempts - 1))
    with engine.begin() as db:
        db.execute(
            text("""UPDATE chat_webhooks SET state=:s,next_attempt=now()+:delay*interval '1 second'
            WHERE id=:i AND attempts=:a AND state='pending'"""),
            {
                "s": state,
                "delay": delay,
                "i": delivery.id,
                "a": delivery.attempts,
            },
        )
    if state == "failed":
        logger.warning("Chat webhook delivery failed after bounded attempts")
    return True


async def watch(engine: Engine, cfg: Settings) -> None:
    """Background worker; no outbound delivery unless an operator opted in."""
    while True:
        try:
            dispatched = await anyio.to_thread.run_sync(dispatch_one, engine, cfg)
        except Exception:  # noqa: BLE001 - temporary database outage stays isolated
            logger.warning("Chat webhook queue unavailable")
            dispatched = False
        await anyio.sleep(0.25 if dispatched else 5)
