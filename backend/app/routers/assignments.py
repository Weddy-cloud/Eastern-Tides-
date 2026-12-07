from fastapi import APIRouter, Depends
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.core.rate_limit import chat_limit
from app.dependencies import ensure_course_access, get_course_or_404, get_db
from app.models.chat import AssignmentSearchRequest, AssignmentSearchResponse
from app.services.rag_service import search_materials_for_assignment
from app.utils.helpers import utcnow

router = APIRouter(prefix="/api/v1/courses/{course_id}/assignments", tags=["assignments"])


@router.post("/search", response_model=AssignmentSearchResponse)
async def search_assignment(
    course_id: str,
    payload: AssignmentSearchRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(chat_limit),
):
    course = await get_course_or_404(db, course_id)
    ensure_course_access(user, course)
    query = payload.question.strip()
    result = await search_materials_for_assignment(db, course_id, query)
    await db.assignment_searches.insert_one(
        {
            "user_id": user["_id"],
            "course_id": course["_id"],
            "query": query[:2000],
            "source_count": len(result["sources"]),
            "no_results": result["no_results"],
            "created_at": utcnow(),
        }
    )
    return result
