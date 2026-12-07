import math

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase


def cosine(a: list[float], b: list[float]) -> float:
    dot = sum(x * y for x, y in zip(a, b))
    na = math.sqrt(sum(x * x for x in a))
    nb = math.sqrt(sum(y * y for y in b))
    if not na or not nb:
        return 0.0
    return dot / (na * nb)


async def find_best_faq(
    db: AsyncIOMotorDatabase,
    course_oid: ObjectId,
    embedding: list[float],
    threshold: float,
) -> tuple[dict | None, float]:
    """Linear scan over a course's FAQs. Courses have at most a few hundred FAQs, so this
    stays well under a millisecond per hundred entries and avoids a second vector index."""
    best, best_score = None, 0.0
    async for faq in db.faqs.find({"course_id": course_oid, "embedding": {"$exists": True}}):
        score = cosine(embedding, faq["embedding"])
        if score > best_score:
            best, best_score = faq, score
    if best is not None and best_score >= threshold:
        return best, best_score
    return None, best_score
