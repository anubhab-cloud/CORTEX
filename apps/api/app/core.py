from pathlib import Path
from typing import Literal

from pydantic import (
    AnyHttpUrl,
    Field,
    PostgresDsn,
    SecretStr,
    field_validator,
    model_validator,
)
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).parents[1] / ".env",
        extra="ignore",
        hide_input_in_errors=True,
    )
    app_env: Literal["development", "test", "production"] = "development"
    database_url: PostgresDsn | None = None
    ai_enabled: bool = False
    chat_webhook_enabled: bool = False
    chat_webhook_url: AnyHttpUrl | None = None
    chat_webhook_secret: SecretStr | None = None
    live_enabled: bool = False
    vision_enabled: bool = False
    gemini_live_model: (
        Literal["gemini-live-1", "gemini-3.8-live", "gemini-4-live"] | None
    ) = None
    ai_provider: Literal["gemini"] = "gemini"
    gemini_api_key: SecretStr | None = None
    gemini_text_model: Literal["gemini-3.5-flash-lite", "gemini-3.6-flash"] = (
        "gemini-3.5-flash-lite"
    )
    gemini_advanced_model: Literal["gemini-3.6-flash"] = "gemini-3.6-flash"
    gemini_embedding_model: Literal["gemini-embedding-2"] = "gemini-embedding-2"
    embedding_dimension: int = Field(default=768, ge=128, le=3072)
    ai_embeddings: bool = False
    ai_max_output_tokens: int = Field(default=1600, ge=128, le=4096)
    ai_max_tool_calls: int = Field(default=4, ge=1, le=4)
    ai_request_timeout: int = Field(default=25, ge=2, le=60)
    ai_daily_token_limit: int = Field(default=100000, ge=0)
    ai_daily_cost_limit: float = Field(default=0, ge=0, allow_inf_nan=False)
    ai_retention_days: int = Field(default=30, ge=1, le=365)
    ai_requests_per_minute: int = Field(default=12, ge=1, le=60)
    ai_top_k: int = Field(default=4, ge=1, le=8)
    ai_threshold: float = Field(default=0.14, gt=0, le=1)
    db_pool_size: int = Field(default=10, ge=1, le=30)
    db_max_overflow: int = Field(default=10, ge=0, le=40)
    db_pool_timeout: int = Field(default=5, ge=1, le=30)
    chunk_size: int = Field(default=700, ge=128, le=1800)
    chunk_overlap: int = Field(default=60, ge=0, le=250)

    @model_validator(mode="after")
    def chunk_bounds(self) -> "Settings":
        if self.chunk_overlap >= self.chunk_size:
            raise ValueError("Overlap must be smaller than the chunk size")
        return self

    @model_validator(mode="after")
    def production_requirements(self) -> "Settings":
        if self.app_env == "production":
            if self.database_url is None:
                raise ValueError("Production requires DATABASE_URL")
            if any(
                not origin.startswith("https://") for origin in self.allowed_origins
            ):
                raise ValueError("Production requires explicit HTTPS browser origins")
        return self

    @model_validator(mode="after")
    def webhook_requirements(self) -> "Settings":
        if self.chat_webhook_enabled:
            url = self.chat_webhook_url
            secret = self.chat_webhook_secret
            if (
                url is None
                or url.scheme != "https"
                or url.username
                or url.password
                or url.query is not None
                or url.fragment is not None
                or secret is None
                or len(secret.get_secret_value().encode()) < 32
            ):
                raise ValueError("Chat webhooks need an HTTPS URL and a 32-byte secret")
            if self.database_url is None:
                raise ValueError("Chat webhooks require DATABASE_URL")
        return self

    @property
    def allowed_origins(self) -> list[str]:
        return [
            item.strip()
            for item in self.cors_allowed_origins.split(",")
            if item.strip()
        ]

    @property
    def ai_state(self) -> str:
        if (
            not self.gemini_api_key
            or not self.gemini_api_key.get_secret_value().strip()
        ):
            return "unconfigured"
        if (
            not self.ai_enabled
            or not self.ai_daily_cost_limit
            or not self.ai_daily_token_limit
        ):
            return "disabled"
        return "configured"

    cors_allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    @field_validator("database_url")
    @classmethod
    def driver(cls, url: PostgresDsn | None) -> PostgresDsn | None:
        if url and url.scheme != "postgresql+psycopg":
            raise ValueError("Use postgresql+psycopg")
        return url

    @field_validator("cors_allowed_origins")
    @classmethod
    def origins(cls, value: str) -> str:
        items = [item.strip() for item in value.split(",") if item.strip()]
        if not items:
            raise ValueError("Provide at least one allowed HTTP origin")
        for item in items:
            url = AnyHttpUrl(item)
            if "*" in item or url.username or url.password or str(url) != item + "/":
                raise ValueError("Use exact HTTP origins without trailing slash")
        return ",".join(items)
