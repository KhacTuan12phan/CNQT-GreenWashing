"""Sinh embedding cho nhánh pháp lý (G3).

Model mặc định: sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2 (384 chiều, đa ngôn ngữ, nên
truy vấn tiếng Việt vẫn tìm được rule viết bằng tiếng Anh). Vector được chuẩn hoá L2 để khoảng cách cosine
của pgvector (<=>) có nghĩa nhất quán.

Model được nạp lười ở lần gọi đầu tiên (vài trăm MB) và giữ trong bộ nhớ. Test thay encoder bằng
set_encoder() để không cần tải model.
"""

from __future__ import annotations

import math
import threading
from collections.abc import Callable, Sequence

EMBEDDING_DIM = 384

Encoder = Callable[[Sequence[str]], list[list[float]]]

_lock = threading.Lock()
_encoder: Encoder | None = None
_encoder_model: str | None = None


class EmbeddingUnavailable(RuntimeError):
    """Chưa cài extra [ml] (sentence-transformers) hoặc không nạp được model."""


def set_encoder(encoder: Encoder | None, model: str | None = None) -> None:
    """Thay encoder (dùng trong test) hoặc xoá để nạp lại model thật."""
    global _encoder, _encoder_model
    with _lock:
        _encoder = encoder
        _encoder_model = model


def _load_sentence_transformer(model_name: str) -> Encoder:
    try:
        from sentence_transformers import SentenceTransformer  # type: ignore[import-not-found]
    except ImportError as exc:  # pragma: no cover - phụ thuộc môi trường
        raise EmbeddingUnavailable('sentence-transformers chưa được cài: pip install -e ".[ml]"') from exc
    try:
        model = SentenceTransformer(model_name, device="cpu")
    except Exception as exc:  # pragma: no cover - phụ thuộc mạng / ổ đĩa
        raise EmbeddingUnavailable(f"không nạp được model {model_name}: {exc}") from exc

    def encode(texts: Sequence[str]) -> list[list[float]]:
        vectors = model.encode(list(texts), batch_size=32, normalize_embeddings=True, show_progress_bar=False)
        return [[float(x) for x in v] for v in vectors]

    return encode


def get_encoder(model_name: str) -> tuple[Encoder, str]:
    global _encoder, _encoder_model
    with _lock:
        if _encoder is None:
            _encoder = _load_sentence_transformer(model_name)
            _encoder_model = model_name
        return _encoder, _encoder_model or model_name


def _l2_normalize(v: list[float]) -> list[float]:
    norm = math.sqrt(sum(x * x for x in v))
    return [x / norm for x in v] if norm > 0 else v


def embed(texts: Sequence[str], model_name: str) -> tuple[list[list[float]], str]:
    encoder, model = get_encoder(model_name)
    vectors = [_l2_normalize(list(v)) for v in encoder(texts)]
    if len(vectors) != len(texts) or any(len(v) != EMBEDDING_DIM for v in vectors):
        raise EmbeddingUnavailable(f"model {model} không trả về vector {EMBEDDING_DIM} chiều")
    return vectors, model
