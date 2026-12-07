import asyncio
import logging

from pinecone import Pinecone

from app.config import settings
from app.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)

_index = None


def _get_index():
    global _index
    if _index is None:
        pc = Pinecone(api_key=settings.pinecone_api_key)
        _index = pc.Index(settings.pinecone_index_name)
    return _index


async def upsert_vectors(course_id: str, vectors: list[dict]) -> None:
    index = _get_index()
    batch_size = 100
    for i in range(0, len(vectors), batch_size):
        batch = vectors[i : i + batch_size]
        await asyncio.to_thread(index.upsert, vectors=batch, namespace=course_id)


async def query_vectors(
    course_id: str,
    query_embedding: list[float],
    top_k: int = 5,
    material_ids: list[str] | None = None,
) -> list[dict]:
    kwargs: dict = {
        "vector": query_embedding,
        "namespace": course_id,
        "top_k": top_k,
        "include_metadata": True,
    }
    if material_ids:
        kwargs["filter"] = {"material_id": {"$in": material_ids}}
    try:
        results = await asyncio.to_thread(_get_index().query, **kwargs)
    except Exception as e:
        raise ExternalServiceError("vector-search", str(e))
    matches = results.get("matches", []) if isinstance(results, dict) else getattr(results, "matches", [])
    out = []
    for match in matches:
        get = match.get if isinstance(match, dict) else lambda k, d=None, m=match: getattr(m, k, d)
        out.append({"id": get("id"), "score": get("score") or 0.0, "metadata": get("metadata", {}) or {}})
    return out


async def delete_material_vectors(course_id: str, material_id: str, vector_ids: list[str] | None = None) -> None:
    """Delete a material's vectors. Prefer explicit IDs: metadata-filter deletes are not
    supported on serverless indexes."""
    index = _get_index()
    try:
        if vector_ids:
            for i in range(0, len(vector_ids), 1000):
                await asyncio.to_thread(index.delete, ids=vector_ids[i : i + 1000], namespace=course_id)
        else:
            await asyncio.to_thread(index.delete, filter={"material_id": material_id}, namespace=course_id)
    except Exception as e:
        if "Namespace not found" in str(e) or getattr(e, "status", None) == 404:
            return  # Nothing indexed for this course yet.
        logger.exception("Failed to delete vectors for material %s", material_id)


async def delete_namespace(course_id: str) -> None:
    try:
        await asyncio.to_thread(_get_index().delete, delete_all=True, namespace=course_id)
    except Exception:
        # Pinecone returns 404 when the namespace never existed.
        logger.warning("Could not delete namespace %s", course_id)


async def ping() -> bool:
    try:
        await asyncio.to_thread(_get_index().describe_index_stats)
        return True
    except Exception:
        return False
