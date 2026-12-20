import pytest
from app.config import Settings
from app.main import create_app
from fastapi.testclient import TestClient


@pytest.fixture
def api():
    settings = Settings()
    assert settings.auth_mode == "demo"
    with TestClient(create_app(settings)) as c:
        yield c
