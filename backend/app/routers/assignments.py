from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_current_user, get_db
from app.models.chat import AssignmentSearchRequest, AssignmentSearchResponse
from app.services.rag_service import search_materials_for_assignment
from app.utils.helpers import to_object_id

router = APIRouter(
    prefix="/api/v1/courses/{course_id}/assignments",
    tags=["assignments"],
)


@router.post("/search", response_model=AssignmentSearchResponse)
async def search_assignment(
    course_id: str,
    payload: AssignmentSearchRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course_oid = to_object_id(course_id)
    course = await db.courses.find_one({"_id": course_oid})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if not payload.question.strip():
        raise HTTPException(status_code=400, detail="Question cannot be empty")

    result = await search_materials_for_assignment(
        course_id, payload.question.strip(), db
    )

    await db.assignment_searches.insert_one({
        "user_id": user["_id"],
        "course_id": course_oid,
        "query": payload.question.strip(),
        "source_count": len(result["sources"]),
        "no_results": result["no_results"],
        "created_at": datetime.now(timezone.utc),
    })

    return result
