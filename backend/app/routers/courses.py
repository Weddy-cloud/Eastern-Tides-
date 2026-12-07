import asyncio

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, EmailStr
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.dependencies import (
    can_manage_course,
    ensure_can_manage,
    get_course_or_404,
    get_current_user,
    get_db,
    is_staff,
    require_role,
)
from app.models.course import CourseCreate, CourseListResponse, CourseResponse, CourseUpdate
from app.services.cloudinary_service import delete_file
from app.services.notification_service import audit, notify_users
from app.services.pinecone_service import delete_namespace
from app.utils.helpers import full_name, safe_regex, serialize_doc, to_object_id, utcnow

router = APIRouter(prefix="/api/v1/courses", tags=["courses"])


async def _lecturer_names(db: AsyncIOMotorDatabase, courses: list[dict]) -> dict[ObjectId, str]:
    ids = list({c.get("lecturer_id") for c in courses if c.get("lecturer_id")})
    if not ids:
        return {}
    cursor = db.users.find({"_id": {"$in": ids}}, {"first_name": 1, "last_name": 1, "email": 1})
    return {u["_id"]: full_name(u) or u.get("email", "") async for u in cursor}


def to_response(course: dict, user: dict, names: dict[ObjectId, str]) -> dict:
    doc = serialize_doc(course)
    doc["lecturer_name"] = names.get(course.get("lecturer_id"), "")
    doc["is_enrolled"] = course["_id"] in (user.get("enrolled_courses") or [])
    doc["can_manage"] = can_manage_course(user, course)
    doc.setdefault("description", "")
    return doc


async def _single_response(db: AsyncIOMotorDatabase, course: dict, user: dict) -> dict:
    return to_response(course, user, await _lecturer_names(db, [course]))


@router.get("", response_model=CourseListResponse)
async def list_courses(
    search: str | None = Query(None, max_length=100),
    department: str | None = Query(None, max_length=100),
    level: int | None = None,
    semester: str | None = None,
    enrolled: bool = False,
    mine: bool = False,
    include_archived: bool = False,
    page: int = Query(1, ge=1),
    limit: int = Query(24, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    query: dict = {}
    if search and search.strip():
        pattern = safe_regex(search)
        query["$or"] = [
            {"title": {"$regex": pattern, "$options": "i"}},
            {"code": {"$regex": pattern, "$options": "i"}},
            {"department": {"$regex": pattern, "$options": "i"}},
        ]
    if department and department.strip():
        query["department"] = {"$regex": safe_regex(department), "$options": "i"}
    if level:
        query["level"] = level
    if semester:
        query["semester"] = semester
    if enrolled:
        query["_id"] = {"$in": user.get("enrolled_courses") or []}
    if mine:
        query["$and"] = [{"$or": [{"lecturer_id": user["_id"]}, {"co_lecturers": user["_id"]}]}]
    if not include_archived:
        query["is_archived"] = {"$ne": True}

    skip = (page - 1) * limit
    total, courses = await asyncio.gather(
        db.courses.count_documents(query),
        db.courses.find(query).sort([("code", 1)]).skip(skip).limit(limit).to_list(length=limit),
    )
    names = await _lecturer_names(db, courses)
    return {"items": [to_response(c, user, names) for c in courses], "total": total, "page": page, "limit": limit}


@router.get("/departments", response_model=list[str])
async def list_departments(db: AsyncIOMotorDatabase = Depends(get_db), _: dict = Depends(get_current_user)):
    departments = await db.courses.distinct("department", {"is_archived": {"$ne": True}})
    return sorted(d for d in departments if d)


@router.post("", response_model=CourseResponse, status_code=status.HTTP_201_CREATED)
async def create_course(
    payload: CourseCreate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(require_role("lecturer", "admin")),
):
    now = utcnow()
    doc = {
        **payload.model_dump(),
        "lecturer_id": user["_id"],
        "co_lecturers": [],
        "student_count": 0,
        "material_count": 0,
        "is_archived": False,
        "created_at": now,
        "updated_at": now,
    }
    try:
        result = await db.courses.insert_one(doc)
    except DuplicateKeyError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=f"Course code {payload.code} already exists")
    doc["_id"] = result.inserted_id
    await audit(db, user, "course.create", "course", result.inserted_id, {"code": payload.code})
    return await _single_response(db, doc, user)


@router.get("/{course_id}", response_model=CourseResponse)
async def get_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    return await _single_response(db, await get_course_or_404(db, course_id), user)


@router.put("/{course_id}", response_model=CourseResponse)
@router.patch("/{course_id}", response_model=CourseResponse)
async def update_course(
    course_id: str,
    payload: CourseUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    update_data = payload.model_dump(exclude_unset=True, exclude_none=True)
    if not update_data:
        return await _single_response(db, course, user)
    update_data["updated_at"] = utcnow()
    try:
        updated = await db.courses.find_one_and_update(
            {"_id": course["_id"]}, {"$set": update_data}, return_document=ReturnDocument.AFTER
        )
    except DuplicateKeyError:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Another course already uses that code")
    await audit(db, user, "course.update", "course", course["_id"], {k: v for k, v in update_data.items() if k != "updated_at"})
    return await _single_response(db, updated, user)


@router.delete("/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    if user.get("role") != "admin" and course.get("lecturer_id") != user["_id"]:
        raise HTTPException(status_code=403, detail="Only the course owner or an admin can delete a course")
    oid = course["_id"]

    public_ids = [m.get("cloudinary_public_id") async for m in db.materials.find({"course_id": oid}, {"cloudinary_public_id": 1})]
    public_ids += [
        d.get("cloudinary_public_id") async for d in db.material_drafts.find({"course_id": oid}, {"cloudinary_public_id": 1})
    ]
    await asyncio.gather(*(delete_file(pid) for pid in public_ids if pid))
    await delete_namespace(str(oid))

    for collection in (
        "materials",
        "material_chunks",
        "chat_messages",
        "faqs",
        "announcements",
        "quizzes",
        "assignment_searches",
        "notifications",
        "material_summaries",
        "material_sections",
        "material_drafts",
    ):
        await db[collection].delete_many({"course_id": oid})
    # Community discussions outlive the course; they just lose the course link.
    await db.questions.update_many({"course_id": oid}, {"$set": {"course_id": None}})
    await db.users.update_many({"enrolled_courses": oid}, {"$pull": {"enrolled_courses": oid}})
    await db.courses.delete_one({"_id": oid})
    await audit(db, user, "course.delete", "course", oid, {"code": course.get("code")})


@router.post("/{course_id}/enroll")
async def enroll_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    if course.get("is_archived"):
        raise HTTPException(status_code=400, detail="This course is archived")
    result = await db.users.update_one(
        {"_id": user["_id"], "enrolled_courses": {"$ne": course["_id"]}},
        {"$addToSet": {"enrolled_courses": course["_id"]}},
    )
    if result.modified_count:
        await db.courses.update_one({"_id": course["_id"]}, {"$inc": {"student_count": 1}})
        return {"message": "Enrolled successfully"}
    return {"message": "Already enrolled"}


@router.delete("/{course_id}/enroll")
async def unenroll_course(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    result = await db.users.update_one(
        {"_id": user["_id"], "enrolled_courses": course["_id"]},
        {"$pull": {"enrolled_courses": course["_id"]}},
    )
    if result.modified_count:
        await db.courses.update_one({"_id": course["_id"], "student_count": {"$gt": 0}}, {"$inc": {"student_count": -1}})
        return {"message": "Unenrolled successfully"}
    return {"message": "Not enrolled"}


@router.get("/{course_id}/students")
async def list_students(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    students = (
        await db.users.find(
            {"enrolled_courses": course["_id"]},
            {"first_name": 1, "last_name": 1, "email": 1, "student_id": 1, "last_seen_at": 1, "avatar_url": 1},
        )
        .sort("last_name", 1)
        .to_list(length=2000)
    )
    return [
        {
            "id": str(s["_id"]),
            "name": full_name(s),
            "email": s.get("email", ""),
            "student_id": s.get("student_id"),
            "avatar_url": s.get("avatar_url"),
            "last_seen_at": s.get("last_seen_at"),
        }
        for s in students
    ]


class CoLecturerRequest(BaseModel):
    email: EmailStr


@router.get("/{course_id}/lecturers")
async def list_lecturers(
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ids = [course["lecturer_id"], *(course.get("co_lecturers") or [])]
    users = {u["_id"]: u async for u in db.users.find({"_id": {"$in": ids}}, {"first_name": 1, "last_name": 1, "email": 1})}
    # Staff emails are visible to the course team only, not to every signed-in user.
    show_email = can_manage_course(user, course)
    return [
        {
            "id": str(i),
            "name": full_name(users.get(i)),
            "email": users.get(i, {}).get("email", "") if show_email else "",
            "is_owner": i == course["lecturer_id"],
        }
        for i in ids
        if i in users
    ]


@router.post("/{course_id}/lecturers", status_code=status.HTTP_201_CREATED)
async def add_co_lecturer(
    course_id: str,
    payload: CoLecturerRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    target = await db.users.find_one({"email": payload.email.lower()})
    if not target:
        raise HTTPException(status_code=404, detail="No user with that email has signed in yet")
    if not is_staff(target):
        raise HTTPException(status_code=400, detail="That user is not a lecturer. Ask an admin to change their role first.")
    if target["_id"] == course["lecturer_id"]:
        raise HTTPException(status_code=400, detail="That user already owns this course")
    await db.courses.update_one({"_id": course["_id"]}, {"$addToSet": {"co_lecturers": target["_id"]}})
    await notify_users(
        db,
        [target["_id"]],
        type="course",
        title=f"You were added as a lecturer on {course['code']}",
        link=f"/lecturer/courses/{course_id}",
        course_id=course["_id"],
    )
    await audit(db, user, "course.add_lecturer", "course", course["_id"], {"email": payload.email})
    return {"message": "Lecturer added"}


@router.delete("/{course_id}/lecturers/{user_id}", status_code=status.HTTP_204_NO_CONTENT)
async def remove_co_lecturer(
    course_id: str,
    user_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    course = await get_course_or_404(db, course_id)
    ensure_can_manage(user, course)
    await db.courses.update_one({"_id": course["_id"]}, {"$pull": {"co_lecturers": to_object_id(user_id)}})
    await audit(db, user, "course.remove_lecturer", "course", course["_id"], {"user_id": user_id})
