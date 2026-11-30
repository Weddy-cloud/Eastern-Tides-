from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_current_user, get_db, require_role
from app.models.chat import (
    AnalyticsResponse,
    ChatMessageResponse,
    ChatRequest,
    ChatResponse,
    FeedbackRequest,
    MaterialUsageStat,
    TopicStat,
)
from app.services.rag_service import answer_question
from app.utils.helpers import serialize_doc, to_object_id

router = APIRouter(prefix="/api/v1/courses/{course_id}/chat", tags=["chat"])


@router.post("", response_model=ChatResponse)
async def ask_question(
    course_id: str,
    payload: ChatRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course_oid = to_object_id(course_id)
    course = await db.courses.find_one({"_id": course_oid})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if not payload.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    result = await answer_question(course_id, payload.question.strip(), db)

    chat_doc = {
        "user_id": user["_id"],
        "course_id": course_oid,
        "question": payload.question.strip(),
        "answer": result["answer"],
        "sources": result["sources"],
        "no_results": result["no_results"],
        "feedback": None,
        "created_at": datetime.now(timezone.utc),
    }
    insert_result = await db.chat_messages.insert_one(chat_doc)

    return {**result, "message_id": str(insert_result.inserted_id)}


@router.get("/history", response_model=list[ChatMessageResponse])
async def get_chat_history(
    course_id: str,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course_oid = to_object_id(course_id)
    skip = (page - 1) * limit

    cursor = (
        db.chat_messages.find({"user_id": user["_id"], "course_id": course_oid})
        .sort("created_at", -1)
        .skip(skip)
        .limit(limit)
    )
    messages = await cursor.to_list(length=limit)
    return [serialize_doc(m) for m in messages]


@router.patch("/{message_id}/feedback")
async def submit_feedback(
    course_id: str,
    message_id: str,
    payload: FeedbackRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    msg_oid = to_object_id(message_id)
    course_oid = to_object_id(course_id)

    message = await db.chat_messages.find_one({
        "_id": msg_oid,
        "course_id": course_oid,
        "user_id": user["_id"],
    })
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")

    await db.chat_messages.update_one(
        {"_id": msg_oid},
        {"$set": {"feedback": payload.feedback}},
    )
    return {"message": "Feedback recorded"}


@router.get("/analytics", response_model=AnalyticsResponse)
async def get_analytics(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(require_role("lecturer", "admin")),
):
    course_oid = to_object_id(course_id)
    course = await db.courses.find_one({"_id": course_oid})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    total_questions = await db.chat_messages.count_documents({"course_id": course_oid})
    unanswered_count = await db.chat_messages.count_documents({
        "course_id": course_oid,
        "no_results": True,
    })
    positive_feedback = await db.chat_messages.count_documents({
        "course_id": course_oid,
        "feedback": 1,
    })
    negative_feedback = await db.chat_messages.count_documents({
        "course_id": course_oid,
        "feedback": -1,
    })

    topic_pipeline = [
        {"$match": {"course_id": course_oid}},
        {"$group": {"_id": "$question", "count": {"$sum": 1}}},
        {"$sort": {"count": -1}},
        {"$limit": 20},
    ]
    topic_results = await db.chat_messages.aggregate(topic_pipeline).to_list(length=20)
    top_topics = [TopicStat(topic=t["_id"], count=t["count"]) for t in topic_results]

    material_pipeline = [
        {"$match": {"course_id": course_oid, "no_results": False}},
        {"$unwind": "$sources"},
        {"$group": {
            "_id": "$sources.material_id",
            "material_title": {"$first": "$sources.material_title"},
            "count": {"$sum": 1},
        }},
        {"$sort": {"count": -1}},
        {"$limit": 10},
    ]
    material_results = await db.chat_messages.aggregate(material_pipeline).to_list(length=10)
    material_usage = [
        MaterialUsageStat(
            material_id=m["_id"],
            material_title=m["material_title"],
            citation_count=m["count"],
        )
        for m in material_results
    ]

    return AnalyticsResponse(
        total_questions=total_questions,
        unanswered_count=unanswered_count,
        positive_feedback=positive_feedback,
        negative_feedback=negative_feedback,
        top_topics=top_topics,
        material_usage=material_usage,
    )
