"""Dịch vụ ML nội bộ của CNQT_Greenwashing (Fastify gọi qua HTTP nội bộ).

  G3: POST /v1/embed          - embedding 384 chiều (chuẩn hoá L2) cho rule pháp lý và truy vấn claim.
                                BM25 chạy ngay trong API (tập rule nhỏ) và gộp với pgvector bằng RRF.
  G4: POST /v1/score          - XGBoost cost-sensitive + hiệu chỉnh xác suất + SHAP (dự kiến)
  G6: POST /v1/finance/...    - hồi quy hedonic, SE phân cụm theo thương hiệu (dự kiến)
"""

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic import BaseModel, Field
from pydantic_settings import BaseSettings, SettingsConfigDict

from app.embedding import EMBEDDING_DIM, EmbeddingUnavailable, embed

VERSION = "0.3.0"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_prefix="ML_", env_file=".env", extra="ignore")

    # Token chia sẻ giữa API gateway và dịch vụ ML; để trống khi chạy local
    internal_token: str = ""
    embedding_model: str = "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2"


settings = Settings()
app = FastAPI(title="CNQT ML service", version=VERSION)


def require_internal_token(x_internal_token: str | None = Header(default=None)) -> None:
    """Chỉ chấp nhận lời gọi từ API gateway khi đã cấu hình ML_INTERNAL_TOKEN."""
    if settings.internal_token and x_internal_token != settings.internal_token:
        raise HTTPException(status_code=401, detail="invalid internal token")


@app.get("/health")
def health() -> dict[str, object]:
    return {"ok": True, "version": VERSION, "embedding_model": settings.embedding_model}


@app.get("/v1/info", dependencies=[Depends(require_internal_token)])
def info() -> dict[str, object]:
    return {"version": VERSION, "capabilities": ["embed"], "embedding_model": settings.embedding_model, "dim": EMBEDDING_DIM}


class EmbedRequest(BaseModel):
    texts: list[str] = Field(min_length=1, max_length=256)


class EmbedResponse(BaseModel):
    embeddings: list[list[float]]
    model: str
    dim: int


@app.post("/v1/embed", response_model=EmbedResponse, dependencies=[Depends(require_internal_token)])
def embed_texts(req: EmbedRequest) -> EmbedResponse:
    """Embedding cho truy vấn claim / rule. Văn bản dài bị cắt ở 4000 ký tự (model chỉ đọc ~128 token đầu)."""
    texts = [t[:4000] for t in req.texts]
    try:
        vectors, model = embed(texts, settings.embedding_model)
    except EmbeddingUnavailable as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from exc
    return EmbedResponse(embeddings=vectors, model=model, dim=EMBEDDING_DIM)
