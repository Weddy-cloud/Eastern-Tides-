"""Text embeddings for retrieval.

Providers (EMBEDDING_PROVIDER):
- `pinecone` (default): Pinecone Inference, model PINECONE_EMBEDDING_MODEL. Uses the Pinecone
  key the app already has and asymmetric embeddings (`passage` for chunks, `query` for questions).
- `huggingface`: Hugging Face Inference API, model EMBEDDING_MODEL (needs HF inference credits).

Vectors from different providers or models are not comparable. After switching, re-index every
material (and re-save FAQs) so the stored vectors and the query vectors come from the same model.
"""

import asyncio
import logging
from typing import Literal

from app.config import settings
from app.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)

InputType = Literal["passage", "query"]

# Pinecone Inference accepts at most 96 inputs per request for its hosted models.
_PINECONE_BATCH = 96

_hf_client = None
_pc_client = None


def _hf():
    global _hf_client
    if _hf_client is None:
        from huggingface_hub import InferenceClient

        _hf_client = InferenceClient(token=settings.hf_api_token or None, timeout=60)
    return _hf_client


def _pinecone():
    global _pc_client
    if _pc_client is None:
        from pinecone import Pinecone

        _pc_client = Pinecone(api_key=settings.pinecone_api_key)
    return _pc_client


def _to_vectors(raw, expected: int) -> list[list[float]]:
    data = raw.tolist() if hasattr(raw, "tolist") else raw
    # A single input can come back as a flat vector rather than a 1-row matrix.
    if expected == 1 and data and isinstance(data[0], (int, float)):
        data = [data]
    vectors = [[float(x) for x in row] for row in data]
    if len(vectors) != expected:
        raise ValueError(f"Expected {expected} embeddings, got {len(vectors)}")
    return vectors


def _embed_huggingface(texts: list[str], input_type: InputType) -> list[list[float]]:
    return _to_vectors(_hf().feature_extraction(texts, model=settings.embedding_model), len(texts))


def _embed_pinecone(texts: list[str], input_type: InputType) -> list[list[float]]:
    vectors: list[list[float]] = []
    for i in range(0, len(texts), _PINECONE_BATCH):
        batch = texts[i : i + _PINECONE_BATCH]
        result = _pinecone().inference.embed(
            model=settings.pinecone_embedding_model,
            inputs=batch,
            parameters={"input_type": input_type, "truncate": "END", "dimension": settings.embedding_dimension},
        )
        vectors.extend(_to_vectors([item["values"] for item in result.data], len(batch)))
    return vectors


_PROVIDERS = {"pinecone": _embed_pinecone, "huggingface": _embed_huggingface}

# Out of credits, bad key, unknown model: retrying won't help.
_PERMANENT = ("401", "402", "403", "404", "Payment Required", "Unauthorized", "Forbidden")


async def generate_embeddings(texts: list[str], attempts: int = 3, input_type: InputType = "passage") -> list[list[float]]:
    if not texts:
        return []
    embed = _PROVIDERS.get(settings.embedding_provider)
    if embed is None:
        raise ExternalServiceError("embeddings", f"Unknown EMBEDDING_PROVIDER '{settings.embedding_provider}'")
    last_error: Exception | None = None
    for attempt in range(attempts):
        try:
            vectors = await asyncio.to_thread(embed, texts, input_type)
            if vectors and len(vectors[0]) != settings.embedding_dimension:
                raise ValueError(
                    f"Embedding model returned {len(vectors[0])} dimensions; EMBEDDING_DIMENSION is "
                    f"{settings.embedding_dimension}"
                )
            return vectors
        except Exception as e:  # network errors, 503 while a model loads, rate limits
            last_error = e
            logger.warning("Embedding attempt %d (%s) failed: %s", attempt + 1, settings.embedding_provider, e)
            if isinstance(e, ValueError) or any(code in str(e) for code in _PERMANENT):
                break
            await asyncio.sleep(1.5 * (attempt + 1))
    raise ExternalServiceError("embeddings", str(last_error))


async def embed_one(text: str) -> list[float]:
    """Embed a question (a student query or an FAQ question)."""
    return (await generate_embeddings([text], input_type="query"))[0]
