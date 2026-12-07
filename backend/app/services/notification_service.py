import logging

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.utils.helpers import utcnow

logger = logging.getLogger(__name__)


async def notify_users(
    db: AsyncIOMotorDatabase,
    user_ids: list[ObjectId],
    *,
    type: str,
    title: str,
    body: str = "",
    link: str = "",
    course_id: ObjectId | None = None,
) -> int:
    if not user_ids:
        return 0
    now = utcnow()
    docs = [
        {
            "user_id": uid,
            "type": type,
            "title": title[:200],
            "body": body[:500],
            "link": link,
            "course_id": course_id,
            "read": False,
            "created_at": now,
        }
        for uid in user_ids
    ]
    try:
        await db.notifications.insert_many(docs, ordered=False)
    except Exception:
        logger.exception("Failed to create %d notifications", len(docs))
        return 0
    return len(docs)


async def notify_course_students(
    db: AsyncIOMotorDatabase,
    course_id: ObjectId,
    *,
    exclude: ObjectId | None = None,
    **kwargs,
) -> int:
    query: dict = {"enrolled_courses": course_id}
    if exclude:
        query["_id"] = {"$ne": exclude}
    ids = [u["_id"] async for u in db.users.find(query, {"_id": 1})]
    return await notify_users(db, ids, course_id=course_id, **kwargs)


async def audit(
    db: AsyncIOMotorDatabase,
    actor: dict,
    action: str,
    target_type: str,
    target_id: ObjectId | str | None,
    details: dict | None = None,
) -> None:
    try:
        await db.audit_logs.insert_one(
            {
                "actor_id": actor["_id"],
                "actor_email": actor.get("email", ""),
                "action": action,
                "target_type": target_type,
                "target_id": str(target_id) if target_id else None,
                "details": details or {},
                "created_at": utcnow(),
            }
        )
    except Exception:
        logger.exception("Failed to write audit log for %s", action)
