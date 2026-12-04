from fastapi.testclient import TestClient

from app.main import app, settings

client = TestClient(app)


def test_health() -> None:
    res = client.get("/health")
    assert res.status_code == 200
    assert res.json()["ok"] is True


def test_internal_token_enforced() -> None:
    settings.internal_token = "secret"
    try:
        assert client.get("/v1/info").status_code == 401
        assert client.get("/v1/info", headers={"x-internal-token": "secret"}).status_code == 200
    finally:
        settings.internal_token = ""
