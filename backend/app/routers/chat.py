import asyncio
import json
import logging
from datetime import timedelta

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from fastapi.responses import StreamingResponse
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.errors import ExternalServiceError
from app.core.rate_limit import chat_limit
from app.dependencies import ensure_can_manage, ensure_course_access, get_course_or_404, get_current_user, get_db
from app.models.chat import (
    AnalyticsResponse,
    ChatMessageResponse,
    ChatRequest,
    ChatResponse,
    ChatSessionSummary,
    FeedbackRequest,
)
from app.services import rag_service
from app.utils.helpers import normalize_question, serialize_doc, to_object_id, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/courses/{course_id}/chat", tags=["chat"])


async def _save_message(db: AsyncIOMotorDatabase, user: dict, course: dict, payload: ChatRequest, result: dict) -> str:
    doc = {
        "user_id": user["_id"],
        "course_id": course["_id"],
        "session_id": payload.session_id,
        "question": payload.question,
        "question_key": normalize_question(payload.question),
        "search_query": result.get("search_query"),
        "answer": result["answer"],
        "sources": result["sources"],
        "citations": result.get("citations", []),
        "no_results": result["no_results"],
        "verified": result.get("verified", False),
        "faq_id": ObjectId(result["faq_id"]) if result.get("faq_id") else None,
        "feedback": None,
        "needs_review": result["no_results"],
        "created_at": utcnow(),
    }
    inserted = await db.chat_messages.insert_one(doc)
    if doc["faq_id"] and doc["verified"]:
        await db.faqs.update_one({"_id": doc["faq_id"]}, {"$inc": {"hit_count": 1}})
    return str(inserted.inserted_id)


@router.post("", response_model=ChatResponse)
async def ask_question(
    course_id: str,
    payload: ChatRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(chat_limit),
):
    course = await get_course_or_404(db, course_id)
    ensure_course_access(user, course)
    history = await rag_service.load_history(db, user["_id"], payload.session_id)
    result = await rag_service.answer_question(db, course_id, payload.question, history, payload.material_ids)
    message_id = await _save_message(db, user, course, payload, result)
    return {**result, "message_id": message_id}


def _sse(event: str, data: dict) -> str:
    return f"event: {event}\ndata: {json.dumps(data, default=str)}\n\n"


@router.post("/stream")
async def ask_question_stream(
    course_id: str,
    payload: ChatRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(chat_limit),
):
    """Server-Sent Events: status → meta (citations) → token* → done (message id). `error` on failure."""
    course = await get_course_or_404(db, course_id)
    ensure_course_access(user, course)
    history = await rag_service.load_history(db, user["_id"], payload.session_id)

    async def events():
        final: dict | None = None
        partial: list[str] = []
        try:
            async for event, data in rag_service.stream_answer(db, course_id, payload.question, history, payload.material_ids):
                if event == "final":
                    final = data
                    continue
                if event == "token":
                    partial.append(data["t"])
                yield _sse(event, data)
            if final is not None:
                message_id = await _save_message(db, user, course, payload, final)
                yield _sse("done", {**{k: v for k, v in final.items() if k != "citations"}, "message_id": message_id})
        except ExternalServiceError as e:
            logger.error("Streaming answer failed: %s", e)
            yield _sse("error", {"detail": "The AI service is temporarily unavailable. Please try again."})
        except asyncio.CancelledError:
            logger.info("Client disconnected mid-stream after %d tokens", len(partial))
            raise
        except Exception:
            logger.exception("Streaming answer crashed")
            yield _sse("error", {"detail": "Something went wrong while answering. Please try again."})

    return StreamingResponse(
        events(),
        media_type="text/event-stream",
        headers={"Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no"},
    )


@router.get("/history", response_model=list[ChatMessageResponse])
async def get_chat_history(
    course_id: str,
    session_id: str | None = Query(None, max_length=64),
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    query: dict = {"user_id": user["_id"], "course_id": to_object_id(course_id)}
    if session_id:
        query["session_id"] = session_id
    messages = (
        await db.chat_messages.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit).to_list(length=limit)
    )
    return [serialize_doc(m) for m in messages]


@router.get("/sessions", response_model=list[ChatSessionSummary])
async def list_sessions(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    pipeline = [
        {"$match": {"user_id": user["_id"], "course_id": to_object_id(course_id), "session_id": {"$ne": None}}},
        {"$sort": {"created_at": 1}},
        {
            "$group": {
                "_id": "$session_id",
                "title": {"$first": "$question"},
                "message_count": {"$sum": 1},
                "last_message_at": {"$last": "$created_at"},
            }
        },
        {"$sort": {"last_message_at": -1}},
        {"$limit": 30},
    ]
    rows = await db.chat_messages.aggregate(pipeline).to_list(length=30)
    return [
        {
            "session_id": r["_id"],
            "title": r["title"][:80],
            "message_count": r["message_count"],
            "last_message_at": r["last_message_at"],
        }
        for r in rows
    ]


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(
    course_id: str,
    session_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    await db.chat_messages.delete_many({"user_id": user["_id"], "course_id": to_object_id(course_id), "session_id": session_id})


@router.patch("/{message_id}/feedback")
async def submit_feedback(
    course_id: str,
    message_id: str,
    payload: FeedbackRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    msg_oid = to_object_id(message_id)
    message = await db.chat_messages.find_one({"_id": msg_oid, "course_id": to_object_id(course_id), "user_id": user["_id"]})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")

    feedback = payload.feedback or None
    update: dict = {"feedback": feedback, "feedback_comment": payload.comment, "feedback_at": utcnow()}
    if not message.get("resolved_at"):
        update["needs_review"] = bool(message.get("no_results")) or feedback == -1
    await db.chat_messages.update_one({"_id": msg_oid}, {"$set": update})
    return {"message": "Feedback recorded"}


@router.get("/analytics", response_model=AnalyticsResponse)
async def get_analytics(
    course_id: str,
    days: int = Query(30, ge=7, le=180),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    oid = course["_id"]
    since = utcnow() - timedelta(days=days)

    async def count(extra: dict) -> int:
        return await db.chat_messages.count_documents({"course_id": oid, **extra})

    (total, unanswered, positive, negative, open_review, faq_hits, active_students) = await asyncio.gather(
        count({}),
        count({"no_results": True}),
        count({"feedback": 1}),
        count({"feedback": -1}),
        count({"needs_review": True}),
        count({"verified": True}),
        db.chat_messages.distinct("user_id", {"course_id": oid, "created_at": {"$gte": since}}),
    )

    topic_rows = await db.chat_messages.aggregate(
        [
            {"$match": {"course_id": oid, "created_at": {"$gte": since}}},
            {"$group": {"_id": {"$ifNull": ["$question_key", "$question"]}, "q": {"$last": "$question"}, "count": {"$sum": 1}}},
            {"$sort": {"count": -1}},
            {"$limit": 15},
        ]
    ).to_list(length=15)

    material_rows = await db.chat_messages.aggregate(
        [
            {"$match": {"course_id": oid, "no_results": False}},
            {"$unwind": "$sources"},
            {
                "$group": {
                    "_id": "$sources.material_id",
                    "material_title": {"$first": "$sources.material_title"},
                    "count": {"$sum": 1},
                }
            },
            {"$sort": {"count": -1}},
            {"$limit": 10},
        ]
    ).to_list(length=10)

    daily_rows = await db.chat_messages.aggregate(
        [
            {"$match": {"course_id": oid, "created_at": {"$gte": since}}},
            {
                "$group": {
                    "_id": {"$dateToString": {"format": "%Y-%m-%d", "date": "$created_at"}},
                    "questions": {"$sum": 1},
                    "unanswered": {"$sum": {"$cond": ["$no_results", 1, 0]}},
                }
            },
        ]
    ).to_list(length=200)
    by_day = {r["_id"]: r for r in daily_rows}
    daily = []
    for i in range(days - 1, -1, -1):
        day = (utcnow() - timedelta(days=i)).strftime("%Y-%m-%d")
        row = by_day.get(day, {})
        daily.append({"date": day, "questions": row.get("questions", 0), "unanswered": row.get("unanswered", 0)})

    return AnalyticsResponse(
        total_questions=total,
        unanswered_count=unanswered,
        positive_feedback=positive,
        negative_feedback=negative,
        active_students=len(active_students),
        enrolled_students=course.get("student_count", 0),
        open_review_count=open_review,
        faq_hits=faq_hits,
        top_topics=[{"topic": r["q"], "count": r["count"]} for r in topic_rows],
        material_usage=[
            {"material_id": r["_id"], "material_title": r["material_title"], "citation_count": r["count"]} for r in material_rows
        ],
        daily=daily,
    )
