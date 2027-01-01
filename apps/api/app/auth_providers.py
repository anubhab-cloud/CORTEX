"""Private, bounded HTTPS adapters. Never expose provider responses or tokens."""

import json
from typing import Any
from urllib.error import URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, ProxyHandler, Request, build_opener

from google.auth.transport.requests import Request as GoogleRequest
from google.oauth2.id_token import verify_oauth2_token

from .core import Settings


class ProviderUnavailable(Exception):
    pass


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(
        self,
        req: Request,
        fp: Any,
        code: int,
        msg: str,
        headers: Any,
        newurl: str,
    ) -> None:
        return None


def post(url: str, body: bytes, headers: dict[str, str]) -> dict[str, Any]:
    try:
        opener = build_opener(NoRedirect(), ProxyHandler({}))
        with opener.open(Request(url, data=body, headers=headers), timeout=5) as res:
            value = json.loads(res.read(65537))
        if not isinstance(value, dict):
            raise TypeError("Invalid response")
        return value
    except (URLError, OSError, ValueError, TypeError) as exc:
        raise ProviderUnavailable() from exc


class BoundedGoogleRequest(GoogleRequest):
    def __call__(
        self,
        url: str,
        method: str = "GET",
        body: bytes | None = None,
        headers: dict[str, str] | None = None,
        timeout: int = 5,
        **kwargs: Any,
    ) -> Any:
        # This transport is used only for Google's public signing certificates.
        return super().__call__(url, method, body, headers, timeout=5, **kwargs)  # type: ignore[no-untyped-call]


def exchange_google(cfg: Settings, code: str, verifier: str) -> dict[str, Any]:
    if not cfg.google_client_id or not cfg.google_client_secret:
        raise ProviderUnavailable()
    response = post(
        "https://oauth2.googleapis.com/token",
        urlencode(
            {
                "code": code,
                "client_id": cfg.google_client_id,
                "client_secret": cfg.google_client_secret.get_secret_value(),
                "code_verifier": verifier,
                "redirect_uri": cfg.google_redirect_uri,
                "grant_type": "authorization_code",
            }
        ).encode(),
        {"Content-Type": "application/x-www-form-urlencoded"},
    )
    token = response.get("id_token")
    if not isinstance(token, str):
        raise ProviderUnavailable()
    try:
        # Verifies signature, expiry, issuer and intended client audience.
        claims: dict[str, Any] = verify_oauth2_token(  # type: ignore[no-untyped-call]
            token, BoundedGoogleRequest(), cfg.google_client_id
        )
        return claims
    except Exception as exc:
        raise ProviderUnavailable() from exc


def send_transactional(cfg: Settings, email: str, subject: str, content: str) -> None:
    if cfg.mail_provider == "brevo" and cfg.brevo_api_key and cfg.brevo_from_email:
        result = post(
            "https://api.brevo.com/v3/smtp/email",
            json.dumps(
                {
                    "sender": {"name": "CORTEX", "email": cfg.brevo_from_email},
                    "to": [{"email": email}],
                    "subject": subject,
                    "textContent": content,
                }
            ).encode(),
            {
                "Content-Type": "application/json",
                "api-key": cfg.brevo_api_key.get_secret_value(),
            },
        )
        if not isinstance(result.get("messageId"), str):
            raise ProviderUnavailable()
        return
    if (
        cfg.mail_provider != "resend"
        or not cfg.resend_api_key
        or not cfg.verification_from_email
    ):
        raise ProviderUnavailable()
    result = post(
        "https://api.resend.com/emails",
        json.dumps(
            {
                "from": cfg.verification_from_email,
                "to": [email],
                "subject": subject,
                "text": content,
            }
        ).encode(),
        {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {cfg.resend_api_key.get_secret_value()}",
        },
    )
    if not isinstance(result.get("id"), str):
        raise ProviderUnavailable()


def send_verification(cfg: Settings, email: str, token: str) -> None:
    url = f"{cfg.auth_public_origin}/verify-email#token={token}"
    send_transactional(
        cfg,
        email,
        "Verify your CORTEX email",
        f"Verify your CORTEX email within 30 minutes: {url}\n\n"
        "Open the link and confirm while signed in to the CORTEX account "
        "that requested it. If you did not request this, ignore the message.",
    )


def send_password_reset(cfg: Settings, email: str, token: str) -> None:
    url = f"{cfg.auth_public_origin}/reset-password#token={token}"
    send_transactional(
        cfg,
        email,
        "Reset your CORTEX password",
        f"Reset your CORTEX password within 20 minutes: {url}\n\n"
        "The link is single-use. You will choose a new password and receive "
        "a new offline recovery code. If you did not request this, ignore the message.",
    )
