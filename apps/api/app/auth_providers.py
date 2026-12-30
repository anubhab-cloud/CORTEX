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


def send_verification(cfg: Settings, email: str, token: str) -> None:
    if not cfg.resend_api_key or not cfg.verification_from_email:
        raise ProviderUnavailable()
    # Fragment avoids transmitting the token to the frontend server or referrer.
    url = f"{cfg.auth_public_origin}/verify-email#token={token}"
    result = post(
        "https://api.resend.com/emails",
        json.dumps(
            {
                "from": cfg.verification_from_email,
                "to": [email],
                "subject": "Verify your CORTEX email",
                "text": (
                    f"Verify your CORTEX email within 30 minutes: {url}\n\n"
                    "Open the link and confirm while signed in to the CORTEX account "
                    "that requested it. If you did not request this, ignore the message."
                ),
            }
        ).encode(),
        {
            "Content-Type": "application/json",
            "Authorization": f"Bearer {cfg.resend_api_key.get_secret_value()}",
        },
    )
    if not isinstance(result.get("id"), str):
        raise ProviderUnavailable()
