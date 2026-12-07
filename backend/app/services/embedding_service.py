import asyncio
import logging

from huggingface_hub import InferenceClient

from app.config import settings
from app.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)

_client: InferenceClient | None = None


def _get_client() -> InferenceClient:
    global _client
    if _client is None:
        _client = InferenceClient(token=settings.hf_api_token or None, timeout=60)
    return _client


def _to_vectors(raw, expected: int) -> list[list[float]]:
    data = raw.tolist() if hasattr(raw, "tolist") else raw
    # A single input can come back as a flat vector rather than a 1-row matrix.
    if expected == 1 and data and isinstance(data[0], (int, float)):
        data = [data]
    vectors = [[float(x) for x in row] for row in data]
    if len(vectors) != expected:
        raise ValueError(f"Expected {expected} embeddings, got {len(vectors)}")
    return vectors


async def generate_embeddings(texts: list[str], attempts: int = 3) -> list[list[float]]:
    if not texts:
        return []
    last_error: Exception | None = None
    for attempt in range(attempts):
        try:
            raw = await asyncio.to_thread(_get_client().feature_extraction, texts, model=settings.embedding_model)
            return _to_vectors(raw, len(texts))
        except Exception as e:  # network errors, 503 while the model loads, etc.
            last_error = e
            logger.warning("Embedding attempt %d failed: %s", attempt + 1, e)
            await asyncio.sleep(1.5 * (attempt + 1))
    raise ExternalServiceError("embeddings", str(last_error))


async def embed_one(text: str) -> list[float]:
    return (await generate_embeddings([text]))[0]
