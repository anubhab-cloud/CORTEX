import pytest
from pydantic import ValidationError

from app.core import Settings


def test_webhook_disabled_by_default() -> None:
    assert not Settings().chat_webhook_enabled


@pytest.mark.parametrize(
    "url,secret",
    [
        ("http://receiver.example.test/hook", "x" * 32),
        ("https://user:password@receiver.example.test/hook", "x" * 32),
        ("https://receiver.example.test/hook?token=secret", "x" * 32),
        ("https://receiver.example.test/hook#raw", "x" * 32),
        ("https://receiver.example.test/hook", "short"),
    ],
)
def test_webhook_configuration_rejects_unsafe_url_or_secret(
    url: str, secret: str
) -> None:
    with pytest.raises(ValidationError):
        Settings(
            chat_webhook_enabled=True,
            chat_webhook_url=url,  # type: ignore[arg-type]
            chat_webhook_secret=secret,  # type: ignore[arg-type]
            database_url="postgresql+psycopg://test@localhost/test",  # type: ignore[arg-type]
        )
