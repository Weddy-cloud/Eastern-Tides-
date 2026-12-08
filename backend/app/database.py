import logging

from motor.motor_asyncio import AsyncIOMotorClient, AsyncIOMotorDatabase
from pymongo import ASCENDING, DESCENDING, TEXT, IndexModel

from app.config import settings

logger = logging.getLogger(__name__)

client: AsyncIOMotorClient | None = None


async def connect_db():
    global client
    client = AsyncIOMotorClient(
        settings.mongodb_uri,
        tz_aware=True,
        serverSelectionTimeoutMS=10_000,
        appname="eastern-tides-api",
    )
    await client.admin.command("ping")
    logger.info("Connected to MongoDB")


async def close_db():
    global client
    if client:
        client.close()
        client = None


def get_database() -> AsyncIOMotorDatabase:
    if client is None:
        raise RuntimeError("Database client not initialized")
    return client[settings.mongodb_db_name]


INDEXES: dict[str, list[IndexModel]] = {
    "users": [
        IndexModel([("clerk_id", ASCENDING)], unique=True),
        IndexModel([("email", ASCENDING)]),
        IndexModel([("role", ASCENDING)]),
    ],
    "courses": [
        IndexModel([("code", ASCENDING)], unique=True),
        IndexModel([("lecturer_id", ASCENDING)]),
        IndexModel([("created_at", DESCENDING)]),
    ],
    "materials": [
        IndexModel([("course_id", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("status", ASCENDING)]),
    ],
    "material_chunks": [
        IndexModel([("material_id", ASCENDING), ("page_number", ASCENDING), ("chunk_index", ASCENDING)]),
        IndexModel([("course_id", ASCENDING)]),
    ],
    "chat_messages": [
        IndexModel([("user_id", ASCENDING), ("course_id", ASCENDING), ("created_at", DESCENDING)]),
        # Study activity across all of a student's courses (/me/progress).
        IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("session_id", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("course_id", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("course_id", ASCENDING), ("needs_review", ASCENDING)]),
    ],
    "assignment_searches": [IndexModel([("course_id", ASCENDING), ("created_at", DESCENDING)])],
    "faqs": [IndexModel([("course_id", ASCENDING), ("created_at", DESCENDING)])],
    "announcements": [IndexModel([("course_id", ASCENDING), ("pinned", DESCENDING), ("created_at", DESCENDING)])],
    "notifications": [
        IndexModel([("user_id", ASCENDING), ("read", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("created_at", ASCENDING)], expireAfterSeconds=60 * 60 * 24 * 90),
    ],
    "quizzes": [IndexModel([("user_id", ASCENDING), ("created_at", DESCENDING)])],
    "material_summaries": [IndexModel([("material_id", ASCENDING)], unique=True)],
    "audit_logs": [IndexModel([("created_at", DESCENDING)])],
    "material_drafts": [
        IndexModel([("course_id", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("status", ASCENDING)]),
    ],
    "material_sections": [
        IndexModel([("material_id", ASCENDING), ("order", ASCENDING)]),
        IndexModel([("course_id", ASCENDING)]),
    ],
    "questions": [
        IndexModel([("last_activity_at", DESCENDING)]),
        IndexModel([("created_at", DESCENDING)]),
        IndexModel([("score", DESCENDING), ("created_at", DESCENDING)]),
        IndexModel([("course_id", ASCENDING), ("last_activity_at", DESCENDING)]),
        IndexModel([("answer_count", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("author_id", ASCENDING), ("created_at", DESCENDING)]),
        IndexModel([("tags", ASCENDING)]),
        IndexModel(
            [("title", TEXT), ("body", TEXT), ("tags", TEXT)],
            weights={"title": 10, "tags": 5, "body": 1},
            name="questions_text",
        ),
    ],
    "answers": [
        IndexModel([("question_id", ASCENDING), ("is_accepted", DESCENDING), ("score", DESCENDING)]),
        IndexModel([("author_id", ASCENDING)]),
    ],
    "votes": [IndexModel([("user_id", ASCENDING), ("target_type", ASCENDING), ("target_id", ASCENDING)], unique=True)],
    "question_views": [IndexModel([("question_id", ASCENDING), ("user_id", ASCENDING)], unique=True)],
}


async def run_migrations(db: AsyncIOMotorDatabase) -> None:
    """Idempotent backfills for documents created before the current schema."""
    missing = {"status": {"$exists": False}}
    await db.materials.update_many({**missing, "is_indexed": True}, {"$set": {"status": "ready"}})
    await db.materials.update_many({**missing, "index_error": {"$nin": [None, ""]}}, {"$set": {"status": "failed"}})
    await db.materials.update_many(missing, {"$set": {"status": "queued"}})
    await db.chat_messages.update_many(
        {"needs_review": {"$exists": False}, "$or": [{"no_results": True}, {"feedback": -1}]},
        {"$set": {"needs_review": True}},
    )
    await db.materials.update_many({"content_source": {"$exists": False}}, {"$set": {"content_source": "pdf"}})


async def ensure_indexes(db: AsyncIOMotorDatabase) -> None:
    for collection, indexes in INDEXES.items():
        try:
            await db[collection].create_indexes(indexes)
        except Exception:
            logger.exception("Failed to create indexes for %s", collection)
