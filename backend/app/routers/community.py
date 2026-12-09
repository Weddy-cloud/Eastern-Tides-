import logging

from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.dependencies import ensure_can_manage, get_course_or_404, get_current_user, get_db
from app.models.community import (
    AnnouncementCreate,
    AnnouncementResponse,
    AnnouncementUpdate,
    FaqCreate,
    FaqResponse,
    FaqUpdate,
    NotificationListResponse,
    ReviewItem,
    ReviewResolve,
)
from app.services.embedding_service import embed_one
from app.services.notification_service import audit, notify_course_students, notify_users
from app.utils.helpers import full_name, serialize_doc, to_object_id, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1", tags=["community"])


# ---------------------------------------------------------------- review inbox


@router.get("/courses/{course_id}/review", response_model=list[ReviewItem])
async def review_inbox(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    rows = await db.chat_messages.aggregate(
        [
            {"$match": {"course_id": course["_id"], "needs_review": True}},
            {"$sort": {"created_at": -1}},
            {
                "$group": {
                    "_id": {"$ifNull": ["$question_key", "$question"]},
                    "question": {"$first": "$question"},
                    "count": {"$sum": 1},
                    "last_asked_at": {"$first": "$created_at"},
                    "message_ids": {"$push": "$_id"},
                    "downvotes": {"$sum": {"$cond": [{"$eq": ["$feedback", -1]}, 1, 0]}},
                    "sample_answer": {"$first": "$answer"},
                    "comments": {"$push": "$feedback_comment"},
                }
            },
            {"$sort": {"count": -1, "last_asked_at": -1}},
            {"$limit": 100},
        ]
    ).to_list(length=100)
    return [
        {
            "key": r["_id"] or "",
            "question": r["question"],
            "count": r["count"],
            "reason": "downvoted" if r["downvotes"] else "unanswered",
            "last_asked_at": r["last_asked_at"],
            "message_ids": [str(m) for m in r["message_ids"][:200]],
            "sample_answer": (r.get("sample_answer") or "")[:600],
            "feedback_comments": [c for c in r.get("comments", []) if c][:5],
        }
        for r in rows
    ]


async def _create_faq(db: AsyncIOMotorDatabase, course: dict, user: dict, question: str, answer: str) -> dict:
    now = utcnow()
    doc = {
        "course_id": course["_id"],
        "question": question.strip(),
        "answer": answer.strip(),
        "author_id": user["_id"],
        "author_name": full_name(user),
        "hit_count": 0,
        "created_at": now,
        "updated_at": now,
    }
    try:
        doc["embedding"] = await embed_one(doc["question"])
    except Exception:
        # The FAQ is still listed for students; it just won't be auto-matched until edited.
        logger.warning("Could not embed FAQ question; saving without embedding")
    result = await db.faqs.insert_one(doc)
    doc["_id"] = result.inserted_id
    return doc


@router.post("/courses/{course_id}/review/resolve")
async def resolve_review(
    course_id: str,
    payload: ReviewResolve,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    ids = [to_object_id(m) for m in payload.message_ids]
    messages = await db.chat_messages.find({"_id": {"$in": ids}, "course_id": course["_id"]}).to_list(length=len(ids))
    if not messages:
        raise HTTPException(status_code=404, detail="No matching questions found")

    answer = (payload.answer or "").strip()
    faq = None
    if answer and payload.publish_to_faq:
        faq = await _create_faq(db, course, user, payload.question or messages[0]["question"], answer)

    update: dict = {"needs_review": False, "resolved_at": utcnow(), "resolved_by": user["_id"]}
    if answer:
        update["lecturer_reply"] = answer
    await db.chat_messages.update_many({"_id": {"$in": [m["_id"] for m in messages]}}, {"$set": update})

    notified = 0
    if answer:
        askers = list({m["user_id"] for m in messages if m["user_id"] != user["_id"]})
        notified = await notify_users(
            db,
            askers,
            type="answer",
            title=f"Your lecturer answered a question in {course['code']}",
            body=messages[0]["question"][:200],
            link=f"/courses/{course_id}?tab=faq",
            course_id=course["_id"],
        )
    await audit(db, user, "review.resolve", "course", course["_id"], {"count": len(messages), "answered": bool(answer)})
    return {"resolved": len(messages), "notified": notified, "faq_id": str(faq["_id"]) if faq else None}


# ----------------------------------------------------------------------- FAQs


def _faq_response(doc: dict) -> dict:
    out = serialize_doc({k: v for k, v in doc.items() if k != "embedding"})
    return out


@router.get("/courses/{course_id}/faqs", response_model=list[FaqResponse])
async def list_faqs(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    faqs = (
        await db.faqs.find({"course_id": course["_id"]}, {"embedding": 0})
        .sort([("hit_count", -1), ("created_at", -1)])
        .to_list(length=500)
    )
    return [_faq_response(f) for f in faqs]


@router.post("/courses/{course_id}/faqs", response_model=FaqResponse, status_code=status.HTTP_201_CREATED)
async def create_faq(
    course_id: str,
    payload: FaqCreate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    return _faq_response(await _create_faq(db, course, user, payload.question, payload.answer))


@router.patch("/faqs/{faq_id}", response_model=FaqResponse)
async def update_faq(
    faq_id: str,
    payload: FaqUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    faq = await db.faqs.find_one({"_id": to_object_id(faq_id)})
    if not faq:
        raise HTTPException(status_code=404, detail="FAQ not found")
    ensure_can_manage(user, await get_course_or_404(db, str(faq["course_id"])))
    update = {k: v.strip() for k, v in payload.model_dump(exclude_unset=True, exclude_none=True).items()}
    if "question" in update:
        try:
            update["embedding"] = await embed_one(update["question"])
        except Exception:
            logger.warning("Could not re-embed FAQ %s", faq_id)
    update["updated_at"] = utcnow()
    updated = await db.faqs.find_one_and_update({"_id": faq["_id"]}, {"$set": update}, return_document=ReturnDocument.AFTER)
    return _faq_response(updated)


@router.delete("/faqs/{faq_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_faq(
    faq_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    faq = await db.faqs.find_one({"_id": to_object_id(faq_id)})
    if not faq:
        raise HTTPException(status_code=404, detail="FAQ not found")
    ensure_can_manage(user, await get_course_or_404(db, str(faq["course_id"])))
    await db.faqs.delete_one({"_id": faq["_id"]})
    await audit(db, user, "faq.delete", "faq", faq["_id"], {"question": faq.get("question", "")[:120]})


# -------------------------------------------------------------- announcements


async def _announcement_responses(db: AsyncIOMotorDatabase, docs: list[dict]) -> list[dict]:
    course_ids = list({d["course_id"] for d in docs})
    codes = {c["_id"]: c.get("code", "") async for c in db.courses.find({"_id": {"$in": course_ids}}, {"code": 1})}
    out = []
    for d in docs:
        item = serialize_doc(d)
        item["course_code"] = codes.get(d["course_id"], "")
        out.append(item)
    return out


@router.get("/courses/{course_id}/announcements", response_model=list[AnnouncementResponse])
async def list_announcements(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    docs = (
        await db.announcements.find({"course_id": course["_id"]}).sort([("pinned", -1), ("created_at", -1)]).to_list(length=100)
    )
    return await _announcement_responses(db, docs)


@router.get("/announcements/feed", response_model=list[AnnouncementResponse])
async def announcement_feed(
    limit: int = Query(10, ge=1, le=50),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course_ids = list(user.get("enrolled_courses") or [])
    if user.get("role") in ("lecturer", "admin"):
        course_ids += [
            c["_id"]
            async for c in db.courses.find({"$or": [{"lecturer_id": user["_id"]}, {"co_lecturers": user["_id"]}]}, {"_id": 1})
        ]
    if not course_ids:
        return []
    docs = (
        await db.announcements.find({"course_id": {"$in": course_ids}}).sort("created_at", -1).limit(limit).to_list(length=limit)
    )
    return await _announcement_responses(db, docs)


@router.post("/courses/{course_id}/announcements", response_model=AnnouncementResponse, status_code=status.HTTP_201_CREATED)
async def create_announcement(
    course_id: str,
    payload: AnnouncementCreate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    now = utcnow()
    doc = {
        "course_id": course["_id"],
        "title": payload.title.strip(),
        "body": payload.body.strip(),
        "pinned": payload.pinned,
        "author_id": user["_id"],
        "author_name": full_name(user),
        "created_at": now,
        "updated_at": now,
    }
    result = await db.announcements.insert_one(doc)
    doc["_id"] = result.inserted_id
    await notify_course_students(
        db,
        course["_id"],
        exclude=user["_id"],
        type="announcement",
        title=f"{course['code']}: {doc['title']}",
        body=doc["body"][:200],
        link=f"/courses/{course_id}?tab=announcements",
    )
    return (await _announcement_responses(db, [doc]))[0]


async def _get_announcement_for_manage(db: AsyncIOMotorDatabase, announcement_id: str, user: dict) -> dict:
    doc = await db.announcements.find_one({"_id": to_object_id(announcement_id)})
    if not doc:
        raise HTTPException(status_code=404, detail="Announcement not found")
    ensure_can_manage(user, await get_course_or_404(db, str(doc["course_id"])))
    return doc


@router.patch("/announcements/{announcement_id}", response_model=AnnouncementResponse)
async def update_announcement(
    announcement_id: str,
    payload: AnnouncementUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    doc = await _get_announcement_for_manage(db, announcement_id, user)
    update = payload.model_dump(exclude_unset=True, exclude_none=True)
    update["updated_at"] = utcnow()
    updated = await db.announcements.find_one_and_update(
        {"_id": doc["_id"]}, {"$set": update}, return_document=ReturnDocument.AFTER
    )
    return (await _announcement_responses(db, [updated]))[0]


@router.delete("/announcements/{announcement_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_announcement(
    announcement_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    doc = await _get_announcement_for_manage(db, announcement_id, user)
    await db.announcements.delete_one({"_id": doc["_id"]})
    await audit(db, user, "announcement.delete", "announcement", doc["_id"], {"title": doc.get("title", "")})


# -------------------------------------------------------------- notifications


@router.get("/notifications", response_model=NotificationListResponse)
async def list_notifications(
    limit: int = Query(20, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    items = await db.notifications.find({"user_id": user["_id"]}).sort("created_at", -1).limit(limit).to_list(length=limit)
    unread = await db.notifications.count_documents({"user_id": user["_id"], "read": False})
    return {"items": [serialize_doc(n) for n in items], "unread_count": unread}


@router.post("/notifications/{notification_id}/read", status_code=status.HTTP_204_NO_CONTENT)
async def mark_read(
    notification_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    await db.notifications.update_one({"_id": to_object_id(notification_id), "user_id": user["_id"]}, {"$set": {"read": True}})


@router.post("/notifications/read-all", status_code=status.HTTP_204_NO_CONTENT)
async def mark_all_read(
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    await db.notifications.update_many({"user_id": user["_id"], "read": False}, {"$set": {"read": True}})
