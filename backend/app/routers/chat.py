from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_current_user, get_db
from app.models.chat import ChatMessageResponse, ChatRequest, ChatResponse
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
        "created_at": datetime.now(timezone.utc),
    }
    await db.chat_messages.insert_one(chat_doc)

    return result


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
