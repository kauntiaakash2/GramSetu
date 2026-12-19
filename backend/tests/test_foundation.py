from concurrent.futures import ThreadPoolExecutor
from datetime import UTC, datetime, timedelta

import jwt
import pytest
from app.config import Settings
from app.main import create_app
from app.security import Identity, fixture_id
from app.seed import seed
from fastapi.testclient import TestClient
from pydantic import ValidationError

BASE = "/api/v1"


@pytest.fixture
def settings():
    return Settings()


@pytest.fixture
def client(settings):
    with TestClient(create_app(settings)) as api:
        yield api


def token(client, settings, name):
    result = client.post(
        BASE + "/auth/demo",
        json={"account": name, "password": Identity(settings).password(name)},
    )
    assert result.status_code == 200
    return {"Authorization": "Bearer " + result.json()["access_token"]}


def test_health_and_repeatable_seed(client, settings):
    assert client.get(BASE + "/health/live").status_code == 200
    assert client.get(BASE + "/health/ready").status_code == 200
    with ThreadPoolExecutor(2) as executor:
        list(executor.map(seed, [settings, settings]))
    headers = token(client, settings, "coordinator")
    profile = client.get(BASE + "/me", headers=headers).json()
    org = profile["memberships"][0]["org_id"]
    rows = client.get(f"{BASE}/organizations/{org}/farmers", headers=headers).json()
    assert len({row["id"] for row in rows}) == len(rows) == 5


@pytest.mark.parametrize(
    "account,org,status",
    [
        ("buyer", "buyer-a", 403),
        ("admin", "village-a", 403),
        ("coordinator", "village-b", 404),
        ("buyer", "village-b", 404),
        ("coordinator-b", "village-b", 200),
    ],
)
def test_scope(client, settings, account, org, status):
    headers = token(client, settings, account)
    headers.update({"X-Role": "coordinator", "X-Org": org})
    response = client.get(
        f"{BASE}/organizations/{fixture_id('org:' + org)}/farmers", headers=headers
    )
    assert response.status_code == status


def test_invalid_login(client):
    assert (
        client.post(
            BASE + "/auth/demo", json={"account": "coordinator", "password": "wrong"}
        ).status_code
        == 401
    )
    assert client.get(BASE + "/me").status_code == 401
    assert (
        client.get(
            BASE + "/me", headers={"Authorization": "Bearer invalid"}
        ).status_code
        == 401
    )


@pytest.mark.parametrize(
    "override", [{"aud": "other"}, {"iss": "other"}, {"exp": 1}, {"sub": "invalid"}]
)
def test_claims(client, settings, override):
    claims = {
        "sub": str(fixture_id("user:buyer")),
        "iss": "gramsetu-local",
        "aud": "gramsetu-api",
        "exp": datetime.now(UTC) + timedelta(minutes=2),
    }
    encoded = jwt.encode(
        claims | override, settings.demo_secret.get_secret_value(), algorithm="HS256"
    )
    assert (
        client.get(
            BASE + "/me", headers={"Authorization": "Bearer " + encoded}
        ).status_code
        == 401
    )


def test_production_guard():
    with pytest.raises(ValidationError):
        Settings(app_env="production", auth_mode="demo")
    hosted = Settings(
        app_env="production",
        auth_mode="supabase",
        supabase_issuer="https://example.invalid/auth/v1",
    )
    with TestClient(create_app(hosted)) as client:
        assert client.post(BASE + "/auth/demo").status_code == 404


def test_unavailable_database():
    settings = Settings(
        database_url="postgresql+psycopg:///unused?host=/nonexistent/gramsetu"
    )
    with TestClient(create_app(settings)) as client:
        assert client.get(BASE + "/health/live").status_code == 200
        response = client.get(BASE + "/health/ready")
        assert response.status_code == 503
        assert response.json()["request_id"] == response.headers["x-request-id"]
        assert "/nonexistent" not in response.text


def test_hosted_asymmetric_verification(settings, monkeypatch):
    """Exercise real signatures with a synthetic issuer key, independent of Supabase."""
    from cryptography.hazmat.primitives.asymmetric import ec

    issuer = "https://issuer.invalid/auth/v1"
    verifier = Identity(
        Settings(app_env="production", auth_mode="supabase", supabase_issuer=issuer)
    )
    private_key = ec.generate_private_key(ec.SECP256R1())
    public_key = jwt.PyJWK.from_json(
        jwt.algorithms.ECAlgorithm.to_jwk(private_key.public_key())
    )
    monkeypatch.setattr(
        verifier.keys, "get_signing_key_from_jwt", lambda token: public_key
    )
    claims = {
        "sub": str(fixture_id("user:buyer")),
        "iss": issuer,
        "aud": "authenticated",
        "exp": datetime.now(UTC) + timedelta(minutes=5),
    }
    assert verifier.verify(
        jwt.encode(claims, private_key, algorithm="ES256")
    ) == fixture_id("user:buyer")
    from fastapi import HTTPException

    with pytest.raises(HTTPException) as caught:
        verifier.verify(
            jwt.encode(
                claims, ec.generate_private_key(ec.SECP256R1()), algorithm="ES256"
            )
        )
    assert caught.value.status_code == 401


def test_fixture_collision_preserves_existing_row(settings):
    from uuid import uuid4

    from app.db import engine_for, organizations
    from app.seed import ensure
    from sqlalchemy import select

    engine = engine_for(settings)
    try:
        with engine.connect() as db:
            existing = {
                "id": uuid4(),
                "name": "Synthetic independent organization",
                "type": "FPO",
            }
            db.execute(organizations.insert().values(**existing))
            with pytest.raises(RuntimeError, match="conflicts"):
                ensure(db, organizations, existing | {"name": "Synthetic replacement"})
            assert (
                db.scalar(
                    select(organizations.c.name).where(
                        organizations.c.id == existing["id"]
                    )
                )
                == existing["name"]
            )
            db.rollback()
    finally:
        engine.dispose()


def test_demo_restoration_is_origin_scoped_and_logout_clears_cookie(client, settings):
    origin = {"Origin": settings.cors_origin}
    uri = BASE + "/auth/demo"
    assert client.post(uri + "/session", headers=origin).status_code == 401
    credentials = {"account": "buyer", "password": Identity(settings).password("buyer")}
    response = client.post(uri, json=credentials, headers=origin)
    assert response.status_code == 200
    cookie = response.headers["set-cookie"].lower()
    assert "httponly" in cookie and "samesite=strict" in cookie
    assert (
        client.post(
            uri + "/session", headers={"Origin": "https://unrelated.invalid"}
        ).status_code
        == 403
    )
    assert (
        client.post(uri + "/session", headers=origin).json()["access_token"]
        == response.json()["access_token"]
    )
    assert client.post(uri + "/logout", headers=origin).status_code == 200
    assert client.post(uri + "/session", headers=origin).status_code == 401
