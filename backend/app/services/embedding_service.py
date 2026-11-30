from huggingface_hub import InferenceClient

from app.config import settings

_client: InferenceClient | None = None


def _get_client() -> InferenceClient:
    global _client
    if _client is None:
        _client = InferenceClient(token=settings.hf_api_token or None)
    return _client


async def generate_embeddings(texts: list[str]) -> list[list[float]]:
    client = _get_client()
    embeddings = client.feature_extraction(
        texts,
        model=settings.embedding_model,
    )
    if hasattr(embeddings, "tolist"):
        return embeddings.tolist()
    return [list(e) for e in embeddings]
