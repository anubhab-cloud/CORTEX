import re
from pathlib import Path
from typing import Literal

from pydantic import (
    AnyHttpUrl,
    Field,
    PostgresDsn,
    SecretStr,
    ValidationInfo,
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
    vercel: bool = False
    vercel_env: str | None = None
    database_url: PostgresDsn | None = None
    auth_public_origin: str | None = None
    auth_google_redirect_uri: str | None = None
    google_client_id: str | None = None
    google_client_secret: SecretStr | None = None
    email_verification_enabled: bool = False
    email_reset_enabled: bool = False
    brevo_api_key: SecretStr | None = None
    brevo_from_email: str | None = None
    reset_hourly_limit: int = Field(default=50, ge=1, le=1000)
    resend_api_key: SecretStr | None = None
    verification_from_email: str | None = None
    verification_hourly_limit: int = Field(default=50, ge=1, le=1000)
    ai_enabled: bool = False
    groq_free_tutor_enabled: bool = False
    groq_free_tutor_free_plan_confirmed: bool = False
    groq_free_tutor_global_daily: int = Field(default=60, ge=1, le=60)
    groq_free_tutor_global_minute: int = Field(default=8, ge=1, le=8)
    groq_free_tutor_account_daily: int = Field(default=12, ge=1, le=12)
    groq_free_tutor_account_minute: int = Field(default=3, ge=1, le=3)
    chat_webhook_enabled: bool = False
    chat_webhook_url: AnyHttpUrl | None = None
    chat_webhook_secret: SecretStr | None = None
    razorpay_trial_enabled: bool = False
    razorpay_test_key_id: str | None = None
    razorpay_test_key_secret: SecretStr | None = None
    razorpay_test_amount_paise: int | None = Field(default=None, ge=100, le=10000)
    live_enabled: bool = False
    vision_enabled: bool = False
    eruku_enabled: bool = False
    hf_token: SecretStr | None = None
    notes_ocr_enabled: bool = False
    ocr_space_api_key: SecretStr | None = None
    notes_ocr_daily_pages_per_account: int = Field(default=12, ge=1, le=25)
    notes_ocr_daily_pages_per_instance: int = Field(default=40, ge=1, le=80)
    gemini_live_model: (
        Literal["gemini-live-1", "gemini-3.8-live", "gemini-4-live"] | None
    ) = None
    ai_provider: Literal["gemini", "ensemble"] = "gemini"
    deepseek_route: Literal["openrouter-free", "direct"] = "openrouter-free"
    openrouter_api_key: SecretStr | None = None
    deepseek_api_key: SecretStr | None = None
    deepseek_model: Literal["deepseek-flash", "deepseek-v4-pro"] = "deepseek-flash"
    groq_api_key: SecretStr | None = None
    groq_model: Literal["openai/gpt-oss-20b", "openai/gpt-oss-120b"] = (
        "openai/gpt-oss-20b"
    )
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
    ai_rank_title_weight: float = Field(default=0.65, ge=0, le=1)
    ai_learned_section: bool = True
    ai_rank_section_weight: float = Field(default=0.35, ge=0, le=1)
    db_connect_timeout: int = Field(default=2, ge=2, le=30)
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

    @property
    def google_enabled(self) -> bool:
        return bool(
            self.google_client_id
            and self.google_client_secret
            and self.google_client_secret.get_secret_value().strip()
        )

    @property
    def external_auth_enabled(self) -> bool:
        return (
            self.google_enabled
            or self.email_verification_enabled
            or self.email_reset_ready
        )

    @property
    def email_reset_ready(self) -> bool:
        # Optional recovery must fail closed, not fail application startup,
        # when an operator stages the flag ahead of provider/origin credentials.
        if (
            not self.email_reset_enabled
            or not self.mail_configured
            or self.database_url is None
            or not self.auth_public_origin
            or self.auth_public_origin not in self.allowed_origins
            or self.auth_public_origin.endswith("/")
        ):
            return False
        try:
            origin = AnyHttpUrl(self.auth_public_origin)
        except ValueError:
            return False
        return not (
            origin.username
            or origin.password
            or origin.query
            or origin.fragment
            or origin.path not in (None, "/")
            or (self.app_env == "production" and origin.scheme != "https")
        )

    @property
    def email_ownership_enabled(self) -> bool:
        return self.email_verification_enabled or self.email_reset_ready

    @property
    def mail_provider(self) -> Literal["brevo", "resend"] | None:
        for provider, key, sender in (
            ("brevo", self.brevo_api_key, self.brevo_from_email),
            ("resend", self.resend_api_key, self.verification_from_email),
        ):
            if (
                key
                and key.get_secret_value().strip()
                and sender
                and re.fullmatch(r"[^@\s]+@[^@\s]+\.[^@\s]+", sender)
            ):
                return "brevo" if provider == "brevo" else "resend"
        return None

    @property
    def mail_configured(self) -> bool:
        return self.mail_provider is not None

    @property
    def google_redirect_uri(self) -> str:
        return self.auth_google_redirect_uri or (
            str(self.auth_public_origin) + "/api/v1/auth/google/callback"
        )

    @model_validator(mode="after")
    def auth_requirements(self) -> "Settings":
        if bool(self.google_client_id) != bool(self.google_client_secret):
            raise ValueError("Google authentication needs both client ID and secret")
        if not self.external_auth_enabled:
            return self
        if (
            self.database_url is None
            or self.auth_public_origin not in self.allowed_origins
        ):
            raise ValueError(
                "External auth needs DATABASE_URL and an exactly allowed AUTH_PUBLIC_ORIGIN"
            )
        if self.auth_google_redirect_uri:
            uri = AnyHttpUrl(self.auth_google_redirect_uri)
            if (
                uri.username
                or uri.password
                or uri.query is not None
                or uri.fragment is not None
                or uri.path != "/api/v1/auth/google/callback"
                or (self.app_env == "production" and uri.scheme != "https")
            ):
                raise ValueError("Use an exact Google callback URI")
            if (
                self.app_env == "production"
                and self.auth_google_redirect_uri
                != str(self.auth_public_origin) + "/api/v1/auth/google/callback"
            ):
                raise ValueError(
                    "Production Google callback must be on AUTH_PUBLIC_ORIGIN"
                )
        origin = AnyHttpUrl(str(self.auth_public_origin))
        if (
            origin.username
            or origin.password
            or origin.query
            or origin.fragment
            or origin.path not in (None, "/")
        ):
            raise ValueError(
                "AUTH_PUBLIC_ORIGIN must be an origin, not a path or URL credentials"
            )
        if self.email_verification_enabled and not self.mail_configured:
            raise ValueError(
                "Email ownership/reset needs Brevo or Resend API key and verified sender"
            )
        return self

    @property
    def hosted_services(self) -> bool:
        return self.vercel and self.vercel_env != "development"

    @model_validator(mode="after")
    def vercel_requirements(self) -> "Settings":
        if self.hosted_services:
            if self.app_env != "production" or self.database_url is None:
                raise ValueError(
                    "Vercel hosting requires production settings and DATABASE_URL"
                )
            if dict(self.database_url.query_params()).get("sslmode") not in {
                "require",
                "verify-ca",
                "verify-full",
            }:
                raise ValueError("Vercel hosting requires explicit database TLS")
            if self.db_pool_size + self.db_max_overflow > 4:
                raise ValueError(
                    "Vercel hosting requires at most four connections per instance"
                )
            if self.chat_webhook_enabled:
                raise ValueError(
                    "Vercel Functions require a separately qualified durable webhook worker"
                )
            if (
                self.ai_enabled
                or self.ai_embeddings
                or self.live_enabled
                or self.vision_enabled
            ):
                raise ValueError("Protected Vercel staging requires providers disabled")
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
    def gemini_state(self) -> str:
        if (
            not self.gemini_api_key
            or not self.gemini_api_key.get_secret_value().strip()
        ):
            return "unconfigured"
        return (
            "configured"
            if self.ai_enabled
            and self.ai_daily_cost_limit
            and self.ai_daily_token_limit
            else "disabled"
        )

    @property
    def ensemble_providers(self) -> list[str]:
        configured = []
        if self.gemini_api_key and self.gemini_api_key.get_secret_value().strip():
            configured.append("gemini")
        for name, key, model in (
            ("groq", self.groq_api_key, self.groq_model),
            (
                "deepseek-openrouter",
                self.openrouter_api_key,
                "deepseek-v4.1-flash-1214:free",
            )
            if self.deepseek_route == "openrouter-free"
            else ("deepseek", self.deepseek_api_key, self.deepseek_model),
        ):
            if key and key.get_secret_value().strip() and model.strip():
                configured.append(name)
        return configured

    @property
    def general_ai_ready(self) -> bool:
        return bool(
            self.groq_free_tutor_enabled
            and self.groq_free_tutor_free_plan_confirmed
            and self.groq_api_key
            and self.groq_api_key.get_secret_value().strip()
        )

    @property
    def ai_state(self) -> str:
        if self.ai_provider == "gemini":
            return self.gemini_state
        if len(self.ensemble_providers) < 2:
            return "unconfigured"
        return (
            "configured"
            if self.ai_enabled
            and self.ai_daily_cost_limit
            and self.ai_daily_token_limit
            else "disabled"
        )

    cors_allowed_origins: str = "http://localhost:3000,http://127.0.0.1:3000"

    @field_validator("database_url", mode="before")
    @classmethod
    def normalize_hosted_driver(cls, value: object, info: ValidationInfo) -> object:
        # Vercel marketplace integrations provide the ordinary PostgreSQL URI.
        # Keep the scheme explicit everywhere else and preserve the TLS query.
        if (
            info.data.get("vercel")
            and info.data.get("vercel_env") != "development"
            and isinstance(value, str)
            and value.startswith("postgresql://")
        ):
            return value.replace("postgresql://", "postgresql+psycopg://", 1)
        return value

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
