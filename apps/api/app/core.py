from pathlib import Path
from typing import Literal

from pydantic import AnyHttpUrl, PostgresDsn, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=Path(__file__).parents[1] / ".env",
        extra="ignore",
        hide_input_in_errors=True,
    )
    app_env: Literal["development", "test", "production"] = "development"
    database_url: PostgresDsn | None = None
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
        for item in value.split(","):
            url = AnyHttpUrl(item)
            if "*" in item or url.username or url.password or str(url) != item + "/":
                raise ValueError("Use exact HTTP origins without trailing slash")
        return value
