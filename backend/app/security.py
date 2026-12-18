import hashlib
import hmac
from datetime import UTC, datetime, timedelta
from uuid import NAMESPACE_URL, UUID, uuid5

import jwt
from fastapi import HTTPException

from .config import Settings

ACCOUNTS = {
    "coordinator": ("village-a", "coordinator"),
    "buyer": ("buyer-a", "buyer"),
    "admin": ("village-a", "admin"),
    "coordinator-b": ("village-b", "coordinator"),
    "buyer-b": ("buyer-b", "buyer"),
}


def fixture_id(name: str) -> UUID:
    return uuid5(NAMESPACE_URL, f"urn:gramsetu:synthetic:v1:{name}")


class Identity:
    def __init__(self, settings: Settings):
        self.settings = settings
        self.demo = settings.auth_mode == "demo"
        self.issuer = "gramsetu-local" if self.demo else settings.supabase_issuer
        self.audience = "gramsetu-api" if self.demo else settings.supabase_audience
        self.keys = (
            None
            if self.demo
            else jwt.PyJWKClient(
                self.issuer.rstrip("/") + "/.well-known/jwks.json", timeout=3
            )
        )

    def password(self, account: str) -> str:
        if not self.demo:
            raise ValueError("Local mode required")
        return hmac.new(
            self.settings.demo_secret.get_secret_value().encode(),
            ("login:" + account).encode(),
            hashlib.sha256,
        ).hexdigest()

    def login(self, account: str, password: str) -> str:
        if not self.demo:
            raise HTTPException(404)
        if (
            not hmac.compare_digest(self.password(account).encode(), password.encode())
            or account not in ACCOUNTS
        ):
            raise HTTPException(401)
        now = datetime.now(UTC)
        return jwt.encode(
            {
                "sub": str(fixture_id("user:" + account)),
                "iss": self.issuer,
                "aud": self.audience,
                "iat": now,
                "exp": now + timedelta(minutes=30),
            },
            self.settings.demo_secret.get_secret_value(),
            algorithm="HS256",
        )

    def verify(self, token: str) -> UUID:
        try:
            key = (
                self.settings.demo_secret.get_secret_value()
                if self.demo
                else self.keys.get_signing_key_from_jwt(token).key
            )
            claims = jwt.decode(
                token,
                key,
                algorithms=["HS256"] if self.demo else ["ES256", "RS256"],
                issuer=self.issuer,
                audience=self.audience,
                options={"require": ["sub", "exp", "iss", "aud"]},
            )
            return UUID(claims["sub"])
        except (jwt.PyJWTError, ValueError, TypeError, AttributeError):
            raise HTTPException(401) from None
