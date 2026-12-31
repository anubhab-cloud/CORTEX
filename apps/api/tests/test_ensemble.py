import json

import httpx
import pytest
from pydantic import SecretStr

from app.ai.ensemble import request_answer
from app.ai.provider import SYSTEM, Meter
from app.core import Settings


@pytest.mark.parametrize("name", ["deepseek", "groq"])
def test_provider_request_contract(monkeypatch: pytest.MonkeyPatch, name: str) -> None:
    cfg = Settings(
        ai_provider="ensemble",
        deepseek_api_key=SecretStr("deep"),
        deepseek_model="deepseek-flash",
        groq_api_key=SecretStr("groq"),
        groq_model="openai/gpt-oss-20b",
    )
    client = httpx.Client

    def handler(req: httpx.Request) -> httpx.Response:
        assert req.url.host == (
            "api.deepseek.com" if name == "deepseek" else "api.groq.com"
        )
        assert req.headers["authorization"] == (
            "Bearer deep" if name == "deepseek" else "Bearer groq"
        )
        body = json.loads(req.content)
        assert body["model"] == (
            "deepseek-flash" if name == "deepseek" else "openai/gpt-oss-20b"
        )
        assert body["response_format"] == {"type": "json_object"}
        return httpx.Response(
            200,
            json={
                "choices": [
                    {
                        "finish_reason": "stop",
                        "message": {
                            "content": '{"citations":["s"],"paragraphs":["answer"]}'
                        },
                    }
                ],
                "usage": {"prompt_tokens": 12, "completion_tokens": 8},
            },
        )

    monkeypatch.setattr(
        "app.ai.ensemble.httpx.Client",
        lambda **kwargs: client(transport=httpx.MockTransport(handler), **kwargs),
    )
    meter = Meter()
    answer = request_answer(cfg, name, "{}", SYSTEM, meter)
    assert answer.citations == ["s"]
    assert meter.incoming == 12 and meter.outgoing == 8 and not meter.uncertain


def test_unconfigured_ensemble_keeps_gemini_features_separate() -> None:
    cfg = Settings(
        ai_provider="ensemble",
        ai_enabled=True,
        ai_daily_cost_limit=1,
        groq_api_key=SecretStr("fixture"),
        groq_model="openai/gpt-oss-20b",
    )
    assert cfg.ai_state == "unconfigured"
    assert cfg.gemini_state == "unconfigured"
    cfg.deepseek_api_key = SecretStr("fixture")
    cfg.deepseek_model = "deepseek-flash"
    assert cfg.ai_state == "configured"
    assert cfg.gemini_state == "unconfigured"
