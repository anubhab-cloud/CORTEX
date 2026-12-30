"""Exercise adapters without networking, including signed Google token validation."""

import base64
import json
import time
from typing import Any
from unittest.mock import Mock

import pytest
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding, rsa
from pydantic import SecretStr

from app import auth_providers
from app.core import Settings


def cfg() -> Settings:
    # Provider tests never use this configuration to contact a real service.
    return Settings().model_copy(
        update={
            "google_client_id": "fixture.apps.googleusercontent.com",
            "google_client_secret": SecretStr("fixture"),
            "auth_public_origin": "http://testserver",
            "resend_api_key": SecretStr("fixture"),
            "verification_from_email": "accounts@example.test",
        }
    )


def encode(value: bytes) -> bytes:
    return base64.urlsafe_b64encode(value).rstrip(b"=")


@pytest.mark.parametrize(
    "invalid", [None, "signature", "issuer", "audience", "expired"]
)
def test_google_adapter_checks_signed_claims(
    monkeypatch: pytest.MonkeyPatch, invalid: str | None
) -> None:
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    claims = {
        "iss": "https://wrong.example.test"
        if invalid == "issuer"
        else "https://accounts.google.com",
        "sub": "fixture-sub",
        "aud": "wrong" if invalid == "audience" else cfg().google_client_id,
        "iat": int(time.time()) - 60,
        "exp": int(time.time()) + (-1 if invalid == "expired" else 60),
    }
    content = (
        encode(json.dumps({"alg": "RS256", "kid": "fixture"}).encode())
        + b"."
        + encode(json.dumps(claims).encode())
    )
    signer = (
        rsa.generate_private_key(public_exponent=65537, key_size=2048)
        if invalid == "signature"
        else key
    )
    signed = (
        content
        + b"."
        + encode(signer.sign(content, padding.PKCS1v15(), hashes.SHA256()))
    )
    cert = (
        key.public_key()
        .public_bytes(
            serialization.Encoding.PEM, serialization.PublicFormat.SubjectPublicKeyInfo
        )
        .decode()
    )
    method = Mock(return_value={"id_token": signed.decode()})
    monkeypatch.setattr(auth_providers, "post", method)

    def mock_request(*args: Any, **kwargs: Any) -> Mock:
        transport = Mock()
        transport.return_value = Mock(
            status=200, data=json.dumps({"fixture": cert}).encode()
        )
        return transport

    monkeypatch.setattr(auth_providers, "BoundedGoogleRequest", mock_request)
    if invalid:
        with pytest.raises(auth_providers.ProviderUnavailable):
            auth_providers.exchange_google(cfg(), "fixture-code", "fixture-verifier")
    else:
        assert (
            auth_providers.exchange_google(cfg(), "fixture-code", "fixture-verifier")[
                "sub"
            ]
            == "fixture-sub"
        )
    args = method.call_args.args
    assert args[0] == "https://oauth2.googleapis.com/token"
    assert b"code_verifier=fixture-verifier" in args[1]


def test_email_adapter_uses_private_token_fragment(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    method = Mock(return_value={"id": "fixture"})
    monkeypatch.setattr(auth_providers, "post", method)
    auth_providers.send_verification(cfg(), "fixture@example.test", "x" * 43)
    url, data, headers = method.call_args.args
    assert url == "https://api.resend.com/emails"
    assert headers["Authorization"] == "Bearer fixture"
    body = json.loads(data)
    assert body["to"] == ["fixture@example.test"]
    assert "/verify-email#token=" + "x" * 43 in body["text"]
