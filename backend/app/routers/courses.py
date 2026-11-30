from datetime import datetime, timezone

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_current_user, get_db, require_role
from app.models.course import CourseCreate, CourseResponse, CourseUpdate
from app.utils.helpers import serialize_doc, to_object_id

router = APIRouter(prefix="/api/v1/courses", tags=["courses"])


@router.get("")
async def list_courses(
    search: str | None = None,
    department: str | None = None,
    level: int | None = None,
    semester: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    query: dict = {}
    if search:
        query["$or"] = [
            {"title": {"$regex": search, "$options": "i"}},
            {"code": {"$regex": search, "$options": "i"}},
            {"department": {"$regex": search, "$options": "i"}},
        ]
    if department:
        query["department"] = {"$regex": department, "$options": "i"}
    if level:
        query["level"] = level
    if semester:
        query["semester"] = semester

    skip = (page - 1) * limit
    total = await db.courses.count_documents(query)
    cursor = db.courses.find(query).sort("created_at", -1).skip(skip).limit(limit)
    courses = await cursor.to_list(length=limit)

    items = []
    for course in courses:
        doc = serialize_doc(course)
        lecturer = await db.users.find_one({"_id": course.get("lecturer_id")})
        if lecturer:
            doc["lecturer_name"] = f"{lecturer.get('first_name', '')} {lecturer.get('last_name', '')}".strip()
        items.append(doc)

    return {"items": items, "total": total, "page": page, "limit": limit}


@router.post("", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
async def create_course(
    payload: CourseCreate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(require_role("lecturer", "admin")),
):
    existing = await db.courses.find_one({"code": payload.code})
    if existing:
        raise HTTPException(status_code=400, detail="Course code already exists")

    now = datetime.now(timezone.utc)
    doc = {
        **payload.model_dump(),
        "lecturer_id": user["_id"],
        "student_count": 0,
        "material_count": 0,
        "created_at": now,
        "updated_at": now,
    }
    result = await db.courses.insert_one(doc)
    doc["_id"] = result.inserted_id
    serialized = serialize_doc(doc)
    serialized["lecturer_name"] = f"{user.get('first_name', '')} {user.get('last_name', '')}".strip()
    return serialized


@router.get("/{course_id}", response_model=CourseResponse)
async def get_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await db.courses.find_one({"_id": to_object_id(course_id)})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    doc = serialize_doc(course)
    lecturer = await db.users.find_one({"_id": course.get("lecturer_id")})
    if lecturer:
        doc["lecturer_name"] = f"{lecturer.get('first_name', '')} {lecturer.get('last_name', '')}".strip()
    return doc


@router.put("/{course_id}", response_model=CourseResponse)
async def update_course(
    course_id: str,
    payload: CourseUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await db.courses.find_one({"_id": to_object_id(course_id)})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if user.get("role") != "admin" and course.get("lecturer_id") != user["_id"]:
        raise HTTPException(status_code=403, detail="Not authorized to update this course")

    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update_data:
        return serialize_doc(course)

    update_data["updated_at"] = datetime.now(timezone.utc)
    await db.courses.update_one({"_id": course["_id"]}, {"$set": update_data})
    updated = await db.courses.find_one({"_id": course["_id"]})
    doc = serialize_doc(updated)
    lecturer = await db.users.find_one({"_id": updated.get("lecturer_id")})
    if lecturer:
        doc["lecturer_name"] = f"{lecturer.get('first_name', '')} {lecturer.get('last_name', '')}".strip()
    return doc


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(require_role("admin")),
):
    oid = to_object_id(course_id)
    course = await db.courses.find_one({"_id": oid})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    await db.materials.delete_many({"course_id": oid})
    await db.material_chunks.delete_many({"course_id": oid})
    await db.chat_messages.delete_many({"course_id": oid})
    await db.users.update_many(
        {"enrolled_courses": oid},
        {"$pull": {"enrolled_courses": oid}},
    )
    await db.courses.delete_one({"_id": oid})


@router.post("/{course_id}/enroll", status_code=status.HTTP_200_OK)
async def enroll_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    oid = to_object_id(course_id)
    course = await db.courses.find_one({"_id": oid})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if oid in user.get("enrolled_courses", []):
        return {"message": "Already enrolled"}

    await db.users.update_one(
        {"_id": user["_id"]},
        {"$addToSet": {"enrolled_courses": oid}},
    )
    await db.courses.update_one({"_id": oid}, {"$inc": {"student_count": 1}})
    return {"message": "Enrolled successfully"}


@router.delete("/{course_id}/enroll", status_code=status.HTTP_200_OK)
async def unenroll_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    oid = to_object_id(course_id)
    course = await db.courses.find_one({"_id": oid})
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    if oid not in user.get("enrolled_courses", []):
        return {"message": "Not enrolled"}

    await db.users.update_one(
        {"_id": user["_id"]},
        {"$pull": {"enrolled_courses": oid}},
    )
    await db.courses.update_one({"_id": oid}, {"$inc": {"student_count": -1}})
    return {"message": "Unenrolled successfully"}
