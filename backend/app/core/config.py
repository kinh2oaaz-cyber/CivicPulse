from typing import List

from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_env: str = "development"  # development | staging | production | test
    app_name: str = "CivicPulse"
    api_v1_prefix: str = "/api/v1"
    debug: bool = False

    database_url: str = "postgresql+psycopg://postgres:postgres@localhost:5432/civicpulse"

    supabase_url: str = ""
    supabase_anon_key: str = ""
    supabase_service_role_key: str = ""
    # Auth verification: configure either JWKS URL (recommended for modern Supabase signing keys)
    # or JWT secret (legacy/shared secret). If both are set, JWKS is used.
    supabase_jwt_secret: str = ""
    supabase_jwt_jwks_url: str = ""
    supabase_jwt_issuer: str = ""  # e.g. https://<project-ref>.supabase.co/auth/v1
    supabase_jwt_audience: str = "authenticated"
    supabase_jwt_algorithms: str = "HS256"  # comma-separated; e.g. HS256 or ES256,RS256
    supabase_storage_bucket: str = "report-media"
    storage_max_upload_bytes: int = 5 * 1024 * 1024
    # Local-dev fallback when Supabase Storage is not configured (never used in production).
    local_storage_enabled: bool = True
    local_storage_dir: str = "uploads"
    local_storage_public_base_url: str = "http://127.0.0.1:8000/uploads"

    cors_origins: str = "http://localhost:5173"

    auth_dev_bypass: bool = False
    dev_admin_email: str = "admin@civicpulse.local"
    rate_limit_enabled: bool = True
    # Simple in-memory limits (per IP, per window). Suitable for single-process modular monolith.
    rate_limit_window_seconds: int = 60
    rate_limit_default_per_window: int = 120
    rate_limit_auth_per_window: int = 20
    rate_limit_report_create_per_window: int = 15
    rate_limit_media_upload_per_window: int = 20
    rate_limit_interaction_per_window: int = 60
    rate_limit_admin_per_window: int = 120

    demo_seed_enabled: bool = True
    demo_seed_reset: bool = False

    @field_validator("cors_origins")
    @classmethod
    def strip_origins(cls, v: str) -> str:
        return v.strip()

    @field_validator("app_env")
    @classmethod
    def normalize_env(cls, v: str) -> str:
        return (v or "development").strip().lower()

    # Single-host deployment (serve built frontend from FastAPI)
    serve_frontend: bool = False
    frontend_dist_dir: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    @property
    def jwt_algorithms_list(self) -> List[str]:
        return [a.strip() for a in self.supabase_jwt_algorithms.split(",") if a.strip()] or ["HS256"]

    @property
    def is_production(self) -> bool:
        return self.app_env == "production"

    @property
    def is_development(self) -> bool:
        return self.app_env in {"development", "dev", "local", "test"}

    @property
    def auth_verification_configured(self) -> bool:
        return bool(self.supabase_jwt_jwks_url or self.supabase_jwt_secret)

    @model_validator(mode="after")
    def validate_production_safety(self):
        if self.is_production:
            if self.auth_dev_bypass:
                raise ValueError("AUTH_DEV_BYPASS must be false in production.")
            if self.debug:
                raise ValueError("DEBUG must be false in production.")
            if not self.auth_verification_configured:
                raise ValueError(
                    "Production requires SUPABASE_JWT_JWKS_URL or SUPABASE_JWT_SECRET for token verification."
                )
            if not self.database_url or "localhost" in self.database_url:
                raise ValueError("Production requires a non-local DATABASE_URL.")
            if any("localhost" in o or "127.0.0.1" in o for o in self.cors_origin_list):
                # Allow explicit override only if not default-looking; keep simple: reject localhost in prod.
                raise ValueError("CORS_ORIGINS must not include localhost in production.")
        return self


settings = Settings()
