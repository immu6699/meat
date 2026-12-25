from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    environment: str = "development"
    app_name: str = "PrimeCut Reserve API"
    api_v1_prefix: str = "/api/v1"
    debug: bool = True

    # Defaults to SQLite locally so developers can run immediately without Docker/Postgres running.
    # Production deployments set DATABASE_URL=postgresql+psycopg://...
    database_url: str = "sqlite:///./primecut.db"

    secret_key: str = "primecut-dev-only-insecure-key-change-in-production-9f8e7d6c5b4a"
    jwt_algorithm: str = "HS256"
    access_token_expire_minutes: int = 60
    refresh_token_expire_days: int = 30
    otp_expire_minutes: int = 5
    otp_max_attempts: int = 5

    cors_origins: str = (
        "http://localhost:5173,http://localhost:5174,http://localhost:3000,"
        "http://127.0.0.1:5173,http://127.0.0.1:5174,http://localhost:8081"
    )

    otp_provider: str = "console"
    otp_return_debug_code: bool = True
    twilio_account_sid: str = ""
    twilio_auth_token: str = ""
    twilio_from_number: str = ""
    msg91_auth_key: str = ""
    msg91_template_id: str = ""

    payment_provider: str = "sandbox"
    payment_webhook_secret: str = "primecut-dev-webhook-secret-change-me"
    razorpay_key_id: str = ""
    razorpay_key_secret: str = ""
    razorpay_webhook_secret: str = ""

    push_provider: str = "console"
    expo_access_token: str = ""

    upload_dir: str = "static/images/uploads"
    max_upload_mb: int = 5

    auto_seed_on_empty_db: bool = True

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.environment.lower() == "production"

    @property
    def base_dir(self) -> Path:
        return Path(__file__).resolve().parents[2]


@lru_cache
def get_settings() -> Settings:
    return Settings()
