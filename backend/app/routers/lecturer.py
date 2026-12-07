"""Endpoints for the lecturer portal (`/lecturer` in the frontend)."""

import asyncio
from datetime import timedelta

from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_db, require_role
from app.utils.helpers import utcnow

router = APIRouter(prefix="/api/v1/lecturer", tags=["lecturer"])

staff_only = require_role("lecturer", "admin")


async def _count_by_course(db: AsyncIOMotorDatabase, collection: str, pipeline: list[dict]) -> list[dict]:
    return await db[collection].aggregate(pipeline).to_list(length=None)


@router.get("/overview")
async def overview(
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(staff_only),
):
    """One-screen summary of every course the caller teaches (owned or co-taught)."""
    courses = (
        await db.courses.find({"$or": [{"lecturer_id": user["_id"]}, {"co_lecturers": user["_id"]}]})
        .sort("code", 1)
        .to_list(length=500)
    )
    ids = [c["_id"] for c in courses]
    week_ago = utcnow() - timedelta(days=7)

    material_rows, review_rows, question_rows, failed, draft_rows, discussion_rows = await asyncio.gather(
        _count_by_course(
            db,
            "materials",
            [
                {"$match": {"course_id": {"$in": ids}}},
                {"$group": {"_id": {"course": "$course_id", "status": "$status"}, "n": {"$sum": 1}}},
            ],
        ),
        _count_by_course(
            db,
            "chat_messages",
            [
                {"$match": {"course_id": {"$in": ids}, "needs_review": True}},
                # The review inbox groups by distinct question, so count distinct questions here too.
                {"$group": {"_id": {"course": "$course_id", "q": {"$ifNull": ["$question_key", "$question"]}}}},
                {"$group": {"_id": "$_id.course", "n": {"$sum": 1}}},
            ],
        ),
        _count_by_course(
            db,
            "chat_messages",
            [
                {"$match": {"course_id": {"$in": ids}, "created_at": {"$gte": week_ago}}},
                {
                    "$group": {
                        "_id": "$course_id",
                        "asked": {"$sum": 1},
                        "unanswered": {"$sum": {"$cond": [{"$eq": ["$no_results", True]}, 1, 0]}},
                    }
                },
            ],
        ),
        db.materials.find(
            {"course_id": {"$in": ids}, "status": "failed"},
            {"title": 1, "course_id": 1, "index_error": 1, "updated_at": 1},
        )
        .sort("updated_at", -1)
        .to_list(length=20),
        _count_by_course(
            db,
            "material_drafts",
            [
                {"$match": {"course_id": {"$in": ids}, "status": {"$in": ["review", "processing", "failed"]}}},
                {"$group": {"_id": {"course": "$course_id", "status": "$status"}, "n": {"$sum": 1}}},
            ],
        ),
        _count_by_course(
            db,
            "questions",
            [
                {"$match": {"course_id": {"$in": ids}, "answer_count": 0, "is_closed": {"$ne": True}}},
                {"$group": {"_id": "$course_id", "n": {"$sum": 1}}},
            ],
        ),
    )
    drafts: dict = {}
    for row in draft_rows:
        drafts.setdefault(row["_id"]["course"], {})[row["_id"]["status"]] = row["n"]
    discussions = {r["_id"]: r["n"] for r in discussion_rows}

    statuses: dict = {}
    for row in material_rows:
        statuses.setdefault(row["_id"]["course"], {})[row["_id"].get("status") or "queued"] = row["n"]
    reviews = {r["_id"]: r["n"] for r in review_rows}
    questions = {r["_id"]: r for r in question_rows}
    codes = {c["_id"]: c["code"] for c in courses}

    items = []
    for c in courses:
        s = statuses.get(c["_id"], {})
        q = questions.get(c["_id"], {})
        items.append(
            {
                "id": str(c["_id"]),
                "code": c["code"],
                "title": c["title"],
                "is_archived": bool(c.get("is_archived")),
                "is_owner": c.get("lecturer_id") == user["_id"],
                "student_count": c.get("student_count", 0),
                "materials": {k: s.get(k, 0) for k in ("ready", "processing", "queued", "failed")},
                "open_reviews": reviews.get(c["_id"], 0),
                "questions_7d": q.get("asked", 0),
                "unanswered_7d": q.get("unanswered", 0),
                "drafts_to_review": drafts.get(c["_id"], {}).get("review", 0),
                "drafts_processing": drafts.get(c["_id"], {}).get("processing", 0),
                "unanswered_discussions": discussions.get(c["_id"], 0),
            }
        )

    active = [i for i in items if not i["is_archived"]]
    return {
        "totals": {
            "courses": len(active),
            "students": sum(i["student_count"] for i in active),
            "materials": sum(sum(i["materials"].values()) for i in active),
            "indexing": sum(i["materials"]["processing"] + i["materials"]["queued"] for i in active),
            "open_reviews": sum(i["open_reviews"] for i in active),
            "questions_7d": sum(i["questions_7d"] for i in active),
            "unanswered_7d": sum(i["unanswered_7d"] for i in active),
            "drafts_to_review": sum(i["drafts_to_review"] for i in active),
            "unanswered_discussions": sum(i["unanswered_discussions"] for i in active),
        },
        "courses": items,
        "failed_materials": [
            {
                "id": str(m["_id"]),
                "title": m.get("title", ""),
                "course_id": str(m["course_id"]),
                "course_code": codes.get(m["course_id"], ""),
                "error": m.get("index_error") or "",
            }
            for m in failed
        ],
    }
