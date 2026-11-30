from pinecone import Pinecone

from app.config import settings

_index = None


def _get_index():
    global _index
    if _index is None:
        pc = Pinecone(api_key=settings.pinecone_api_key)
        _index = pc.Index(settings.pinecone_index_name)
    return _index


async def upsert_vectors(
    course_id: str,
    vectors: list[dict],
):
    index = _get_index()
    batch_size = 100
    for i in range(0, len(vectors), batch_size):
        batch = vectors[i : i + batch_size]
        index.upsert(
            vectors=[
                {
                    "id": v["id"],
                    "values": v["values"],
                    "metadata": v["metadata"],
                }
                for v in batch
            ],
            namespace=course_id,
        )


async def query_vectors(
    course_id: str,
    query_embedding: list[float],
    top_k: int = 5,
) -> list[dict]:
    index = _get_index()
    results = index.query(
        vector=query_embedding,
        namespace=course_id,
        top_k=top_k,
        include_metadata=True,
    )
    return [
        {
            "id": match["id"],
            "score": match["score"],
            "metadata": match.get("metadata", {}),
        }
        for match in results.get("matches", [])
    ]


async def delete_material_vectors(course_id: str, material_id: str):
    index = _get_index()
    index.delete(
        filter={"material_id": material_id},
        namespace=course_id,
    )
