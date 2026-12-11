import math

from fastapi.testclient import TestClient

from app.embedding import EMBEDDING_DIM, set_encoder
from app.main import app, settings

client = TestClient(app)


def fake_encoder(texts):
    # Vector tất định theo độ dài văn bản, chưa chuẩn hoá: kiểm tra service tự chuẩn hoá L2
    return [[float(len(t) + i) for i in range(EMBEDDING_DIM)] for t in texts]


def test_embed_returns_normalized_vectors() -> None:
    set_encoder(fake_encoder, "fake-model")
    try:
        res = client.post("/v1/embed", json={"texts": ["carbon neutral", "100% organic cotton"]})
        assert res.status_code == 200
        body = res.json()
        assert body["model"] == "fake-model"
        assert body["dim"] == EMBEDDING_DIM
        assert len(body["embeddings"]) == 2
        for v in body["embeddings"]:
            assert len(v) == EMBEDDING_DIM
            assert math.isclose(math.sqrt(sum(x * x for x in v)), 1.0, rel_tol=1e-6)
    finally:
        set_encoder(None)


def test_embed_validates_input_and_token() -> None:
    set_encoder(fake_encoder, "fake-model")
    settings.internal_token = "secret"
    try:
        assert client.post("/v1/embed", json={"texts": ["x"]}).status_code == 401
        assert client.post("/v1/embed", json={"texts": []}, headers={"x-internal-token": "secret"}).status_code == 422
        ok = client.post("/v1/embed", json={"texts": ["x"]}, headers={"x-internal-token": "secret"})
        assert ok.status_code == 200
    finally:
        settings.internal_token = ""
        set_encoder(None)


def test_embed_wrong_dimension_is_503() -> None:
    set_encoder(lambda texts: [[1.0, 2.0] for _ in texts], "tiny")
    try:
        assert client.post("/v1/embed", json={"texts": ["x"]}).status_code == 503
    finally:
        set_encoder(None)
