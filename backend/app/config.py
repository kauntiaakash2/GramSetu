from typing import Literal
from urllib.parse import urlsplit

from pydantic import SecretStr, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict
from sqlalchemy.engine import make_url


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env", extra="ignore", hide_input_in_errors=True
    )
    app_env: Literal["local", "production"] = "production"
    auth_mode: Literal["demo", "supabase"] = "supabase"
    database_url: SecretStr
    demo_secret: SecretStr | None = None
    supabase_issuer: str = ""
    supabase_audience: str = "authenticated"
    cors_origin: str = "http://127.0.0.1:5173"

    @model_validator(mode="after")
    def validate_modes(self):
        if (
            make_url(self.database_url.get_secret_value()).drivername
            != "postgresql+psycopg"
        ):
            raise ValueError("PostgreSQL with psycopg is required")
        if self.auth_mode == "demo":
            if (
                self.app_env != "local"
                or not self.demo_secret
                or len(self.demo_secret.get_secret_value()) < 32
            ):
                raise ValueError(
                    "Demo requires explicit local mode and a strong local secret"
                )
        elif (
            not self.supabase_issuer.startswith("https://")
            or not self.supabase_audience
        ):
            raise ValueError("Configure the HTTPS Supabase issuer and audience")
        if (
            urlsplit(self.cors_origin).scheme not in ("https", "http")
            or "*" in self.cors_origin
        ):
            raise ValueError("Configure a single explicit origin")
        return self
