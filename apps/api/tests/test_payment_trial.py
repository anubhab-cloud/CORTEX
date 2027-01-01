"""Exercise real endpoints using simulated gateway responses only."""

from uuid import UUID

import httpx
import pytest
from fastapi.testclient import TestClient
from httpx2 import Response as ClientResponse
from pydantic import SecretStr

from app import payment_trial
from app.auth import Account, current
from app.core import Settings
from app.main import app

HEADERS = {"X-Cortex": "web"}
UID = UUID("e8b8ad49-c4e2-49fb-9ad7-22ff5fb768d4")


@pytest.fixture
def trial(monkeypatch: pytest.MonkeyPatch) -> tuple[TestClient, Account, Settings]:
    user = Account(id=UID, email="admin@example.invalid", role="admin")
    monkeypatch.setitem(app.dependency_overrides, current, lambda: user)
    cfg = Settings(
        razorpay_trial_enabled=True,
        razorpay_test_key_id="rzp_test_demo",
        razorpay_test_key_secret=SecretStr("local-fixture-not-a-provider-secret"),
        razorpay_test_amount_paise=1234,
    )
    monkeypatch.setitem(app.state._state, "settings", cfg)
    return TestClient(app), user, cfg


def run(api: TestClient, action: str = "create", **extra: object) -> ClientResponse:
    return api.post(
        "/api/v1/payments/test/checkout",
        json={"action": action, **extra},
        headers=HEADERS,
    )


def test_disabled_access_boundaries(
    trial: tuple[TestClient, Account, Settings], monkeypatch: pytest.MonkeyPatch
) -> None:
    api, user, cfg = trial

    def forbidden(*args: object) -> None:
        pytest.fail("Forbidden provider call")

    monkeypatch.setattr(payment_trial, "client", forbidden)
    assert (
        api.post(
            "/api/v1/payments/test/checkout", json={"action": "create"}
        ).status_code
        == 403
    )
    cfg.razorpay_test_key_id = "rzp_live_sample"
    assert api.get("/api/v1/payments/test/options").json() == {
        "enabled": False,
        "amount_paise": None,
    }
    assert run(api).status_code == 503
    cfg.razorpay_test_key_id = "rzp_test_demo"
    cfg.razorpay_trial_enabled = False
    assert run(api).status_code == 503
    cfg.razorpay_trial_enabled = True
    assert run(api, amount=1).status_code == 422
    user.role = "student"
    assert run(api).status_code == 403


def test_simulated_provider_round_trip(
    trial: tuple[TestClient, Account, Settings], monkeypatch: pytest.MonkeyPatch
) -> None:
    api, _, _ = trial
    records: dict[str, dict[str, object]] = {}
    posts: list[dict[str, object]] = []

    def handler(req: httpx.Request) -> httpx.Response:
        import json

        assert req.url.host == "api.razorpay.com"
        if req.method == "GET":
            ref = req.url.params["reference_id"]
            return httpx.Response(
                200, json={"payment_links": [records[ref]] if ref in records else []}
            )
        data = json.loads(req.content)
        posts.append(data)
        assert data["amount"] == 1234 and data["currency"] == "INR"
        assert (
            data["notify"] == {"sms": False, "email": False}
            and not data["accept_partial"]
        )
        assert "customer" not in data
        ref = data["reference_id"]
        records[ref] = dict(
            data, status="created", amount_paid=0, short_url="https://rzp.io/i/test"
        )
        return httpx.Response(200, json=records[ref])

    monkeypatch.setattr(
        payment_trial,
        "client",
        lambda *_: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    assert api.get("/api/v1/payments/test/options").json() == {
        "enabled": True,
        "amount_paise": 1234,
    }
    assert run(api, "refresh").json()["status"] == "not_created"
    assert run(api).json()["checkout_url"] == "https://rzp.io/i/test"
    assert run(api).json()["status"] == "created"
    assert len(posts) == 1
    original = next(iter(records.values()))
    original["status"] = "paid"
    assert run(api, "refresh").status_code == 502
    original["amount_paid"] = 1234
    assert run(api, "refresh").json() == {
        "status": "paid",
        "amount_paise": 1234,
        "checkout_url": None,
    }


@pytest.mark.parametrize(
    "change",
    [
        {"reference_id": "wrong"},
        {"currency": "USD"},
        {"amount": 1233},
        {"status": "unknown"},
        {"short_url": "https://not-razorpay.example/i/test"},
    ],
)
def test_untrusted_response(
    trial: tuple[TestClient, Account, Settings],
    monkeypatch: pytest.MonkeyPatch,
    change: dict[str, object],
) -> None:
    api, _, _ = trial

    def handler(req: httpx.Request) -> httpx.Response:
        r = {
            "reference_id": req.url.params["reference_id"],
            "currency": "INR",
            "amount": 1234,
            "amount_paid": 0,
            "status": "created",
            "short_url": "https://rzp.io/i/test",
        }
        return httpx.Response(200, json={"payment_links": [dict(r, **change)]})

    monkeypatch.setattr(
        payment_trial,
        "client",
        lambda *_: httpx.Client(transport=httpx.MockTransport(handler)),
    )
    assert run(api, "refresh").status_code == 502
