"""Dịch vụ ML nội bộ của CNQT_Greenwashing.

G1 chỉ dựng khung và /health. Các endpoint dự kiến (Fastify gọi qua HTTP nội bộ):
  G3: POST /embed            — sinh embedding 384 chiều cho rules / truy vấn
      POST /retrieve/bm25    — BM25 trên tập rule
  G4: POST /score            — XGBoost cost-sensitive + hiệu chỉnh xác suất + SHAP
  G6: POST /finance/hedonic  — hồi quy hedonic, SE phân cụm theo thương hiệu
"""

from fastapi import Depends, FastAPI, Header, HTTPException
from pydantic_settings import BaseSettings, SettingsConfigDict

VERSION = "0.1.0"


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
    return {"version": VERSION, "capabilities": []}
