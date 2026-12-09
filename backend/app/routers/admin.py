"""Admin API behind the /cms console.

Cross-course listings and platform-wide actions live here. Per-item edits that already exist elsewhere
(editing or deleting a course, re-indexing a material, moderating a discussion, editing a FAQ or an
announcement) are reused by the console directly, because admins pass every course permission check.
"""

import asyncio
from datetime import timedelta
from typing import Literal

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pydantic import BaseModel, EmailStr, Field
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.dependencies import get_course_or_404, get_db, is_staff, require_role
from app.models.course import CourseCreate
from app.models.user import RoleUpdate, SuspensionUpdate, UserListResponse, UserResponse, UserUpdate
from app.services.notification_service import audit, notify_users
from app.services.role_service import RoleChangeError
from app.services.role_service import change_role as apply_role_change
from app.utils.helpers import full_name, safe_regex, serialize_doc, to_object_id, utcnow

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

admin_only = require_role("admin")


# ---------------------------------------------------------------- helpers


def _regex(term: str) -> dict:
    return {"$regex": safe_regex(term), "$options": "i"}


async def _paged(collection, query: dict, sort: list, page: int, limit: int, projection: dict | None = None):
    total, docs = await asyncio.gather(
        collection.count_documents(query),
        collection.find(query, projection).sort(sort).skip((page - 1) * limit).limit(limit).to_list(length=limit),
    )
    return total, docs


async def _people(db: AsyncIOMotorDatabase, ids) -> dict[ObjectId, dict]:
    ids = list({i for i in ids if i})
    if not ids:
        return {}
    cursor = db.users.find({"_id": {"$in": ids}}, {"first_name": 1, "last_name": 1, "email": 1})
    return {u["_id"]: {"name": full_name(u) or u.get("email", ""), "email": u.get("email", "")} async for u in cursor}


async def _course_codes(db: AsyncIOMotorDatabase, ids) -> dict[ObjectId, str]:
    ids = list({i for i in ids if i})
    if not ids:
        return {}
    return {c["_id"]: c.get("code", "") async for c in db.courses.find({"_id": {"$in": ids}}, {"code": 1})}


async def _get_user_or_404(db: AsyncIOMotorDatabase, user_id: str) -> dict:
    user = await db.users.find_one({"_id": to_object_id(user_id)})
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
    return user


async def _staff_by_email(db: AsyncIOMotorDatabase, email: str) -> dict:
    target = await db.users.find_one({"email": email.lower()})
    if not target:
        raise HTTPException(status_code=404, detail="No user with that email has signed in yet")
    if not is_staff(target):
        raise HTTPException(status_code=400, detail="Courses can only be owned by lecturers or admins. Change their role first.")
    return target


# ---------------------------------------------------------------- overview


@router.get("/stats")
async def platform_stats(db: AsyncIOMotorDatabase = Depends(get_db), _: dict = Depends(admin_only)):
    week_ago = utcnow() - timedelta(days=7)
    counts = {
        "users": db.users.count_documents({}),
        "students": db.users.count_documents({"role": "student"}),
        "lecturers": db.users.count_documents({"role": "lecturer"}),
        "admins": db.users.count_documents({"role": "admin"}),
        "suspended_users": db.users.count_documents({"is_suspended": True}),
        "active_users_last_7d": db.users.count_documents({"last_seen_at": {"$gte": week_ago}}),
        "new_users_last_7d": db.users.count_documents({"created_at": {"$gte": week_ago}}),
        "courses": db.courses.count_documents({}),
        "archived_courses": db.courses.count_documents({"is_archived": True}),
        "materials": db.materials.count_documents({}),
        "failed_materials": db.materials.count_documents({"status": "failed"}),
        "processing_materials": db.materials.count_documents({"status": {"$in": ["queued", "processing"]}}),
        "drafts_in_review": db.material_drafts.count_documents({"status": "review"}),
        "questions": db.chat_messages.count_documents({}),
        "questions_last_7d": db.chat_messages.count_documents({"created_at": {"$gte": week_ago}}),
        "unanswered_last_7d": db.chat_messages.count_documents({"created_at": {"$gte": week_ago}, "no_results": True}),
        "needs_review": db.chat_messages.count_documents({"needs_review": True}),
        "discussions": db.questions.count_documents({}),
        "unanswered_discussions": db.questions.count_documents({"answer_count": 0, "is_closed": {"$ne": True}}),
        "faqs": db.faqs.count_documents({}),
        "announcements": db.announcements.count_documents({}),
    }
    values = await asyncio.gather(*counts.values())
    return dict(zip(counts.keys(), values))


# ---------------------------------------------------------------- people


@router.get("/users", response_model=UserListResponse)
async def list_users(
    search: str | None = Query(None, max_length=100),
    role: str | None = None,
    suspended: bool | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    query: dict = {}
    if search and search.strip():
        query["$or"] = [{f: _regex(search)} for f in ("email", "first_name", "last_name", "student_id")]
    if role:
        query["role"] = role
    if suspended is not None:
        query["is_suspended"] = True if suspended else {"$ne": True}
    total, users = await _paged(db.users, query, [("created_at", -1)], page, limit)
    return {"items": [serialize_doc(u) for u in users], "total": total, "page": page, "limit": limit}


@router.get("/users/{user_id}")
async def user_detail(user_id: str, db: AsyncIOMotorDatabase = Depends(get_db), _: dict = Depends(admin_only)):
    user = await _get_user_or_404(db, user_id)
    oid = user["_id"]
    enrolled, teaching, messages, quizzes, questions, answers = await asyncio.gather(
        db.courses.find({"_id": {"$in": user.get("enrolled_courses") or []}}, {"code": 1, "title": 1, "is_archived": 1}).to_list(
            length=500
        ),
        db.courses.find(
            {"$or": [{"lecturer_id": oid}, {"co_lecturers": oid}]}, {"code": 1, "title": 1, "is_archived": 1, "lecturer_id": 1}
        ).to_list(length=500),
        db.chat_messages.count_documents({"user_id": oid}),
        db.quizzes.count_documents({"user_id": oid}),
        db.questions.count_documents({"author_id": oid}),
        db.answers.count_documents({"author_id": oid}),
    )

    def course_item(c: dict) -> dict:
        return {
            "id": str(c["_id"]),
            "code": c.get("code", ""),
            "title": c.get("title", ""),
            "is_archived": bool(c.get("is_archived")),
            "is_owner": c.get("lecturer_id") == oid,
        }

    return {
        "user": UserResponse(**serialize_doc(user)).model_dump(mode="json"),
        "reputation": user.get("reputation", 0),
        "enrolled": [course_item(c) for c in enrolled],
        "teaching": [course_item(c) for c in teaching],
        "counts": {"messages": messages, "quizzes": quizzes, "questions": questions, "answers": answers},
    }


@router.patch("/users/{user_id}", response_model=UserResponse)
async def update_user(
    user_id: str,
    payload: UserUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    admin: dict = Depends(admin_only),
):
    user = await _get_user_or_404(db, user_id)
    changes = payload.model_dump(exclude_unset=True)
    if not changes:
        return serialize_doc(user)
    updated = await db.users.find_one_and_update(
        {"_id": user["_id"]}, {"$set": {**changes, "updated_at": utcnow()}}, return_document=ReturnDocument.AFTER
    )
    await audit(db, admin, "user.update", "user", user["_id"], changes)
    return serialize_doc(updated)


@router.patch("/users/{user_id}/role", response_model=UserResponse)
async def change_role(
    user_id: str,
    payload: RoleUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    admin: dict = Depends(admin_only),
):
    oid = to_object_id(user_id)
    if oid == admin["_id"] and payload.role != "admin":
        raise HTTPException(status_code=400, detail="You can't remove your own admin role")
    target = await _get_user_or_404(db, user_id)
    try:
        updated = await apply_role_change(db, target, payload.role, actor=admin, source="admin_console")
    except RoleChangeError as e:
        raise HTTPException(status_code=400, detail=str(e))
    return serialize_doc(updated)


@router.patch("/users/{user_id}/suspension", response_model=UserResponse)
async def set_suspension(
    user_id: str,
    payload: SuspensionUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    admin: dict = Depends(admin_only),
):
    oid = to_object_id(user_id)
    if oid == admin["_id"]:
        raise HTTPException(status_code=400, detail="You can't suspend yourself")
    updated = await db.users.find_one_and_update(
        {"_id": oid},
        {"$set": {"is_suspended": payload.is_suspended, "updated_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="User not found")
    await audit(db, admin, "user.suspend" if payload.is_suspended else "user.unsuspend", "user", oid)
    return serialize_doc(updated)


class EnrollmentRequest(BaseModel):
    course_id: str


@router.post("/users/{user_id}/enrollments", status_code=status.HTTP_201_CREATED)
async def enroll_user(
    user_id: str,
    payload: EnrollmentRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    admin: dict = Depends(admin_only),
):
    user = await _get_user_or_404(db, user_id)
    course = await get_course_or_404(db, payload.course_id)
    result = await db.users.update_one(
        {"_id": user["_id"], "enrolled_courses": {"$ne": course["_id"]}},
        {"$addToSet": {"enrolled_courses": course["_id"]}},
    )
    if not result.modified_count:
        raise HTTPException(status_code=409, detail=f"Already enrolled in {course['code']}")
    await db.courses.update_one({"_id": course["_id"]}, {"$inc": {"student_count": 1}})
    await audit(db, admin, "user.enroll", "user", user["_id"], {"course": course["code"]})
    return {"message": "Enrolled"}


@router.delete("/users/{user_id}/enrollments/{course_id}", status_code=status.HTTP_204_NO_CONTENT)
async def unenroll_user(
    user_id: str,
    course_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    admin: dict = Depends(admin_only),
):
    user = await _get_user_or_404(db, user_id)
    cid = to_object_id(course_id)
    result = await db.users.update_one({"_id": user["_id"], "enrolled_courses": cid}, {"$pull": {"enrolled_courses": cid}})
    if result.modified_count:
        await db.courses.update_one({"_id": cid, "student_count": {"$gt": 0}}, {"$inc": {"student_count": -1}})
        await audit(db, admin, "user.unenroll", "user", user["_id"], {"course_id": course_id})


# ---------------------------------------------------------------- courses


@router.get("/courses")
async def list_all_courses(
    search: str | None = Query(None, max_length=100),
    state: Literal["all", "active", "archived"] = "all",
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    query: dict = {}
    if search and search.strip():
        query["$or"] = [{f: _regex(search)} for f in ("code", "title", "department")]
    if state == "active":
        query["is_archived"] = {"$ne": True}
    elif state == "archived":
        query["is_archived"] = True
    total, courses = await _paged(db.courses, query, [("code", 1)], page, limit)
    people = await _people(db, [c.get("lecturer_id") for c in courses])
    items = []
    for c in courses:
        owner = people.get(c.get("lecturer_id"), {})
        item = serialize_doc(c)
        item.update(
            description=c.get("description", ""),
            is_archived=bool(c.get("is_archived")),
            owner_name=owner.get("name", ""),
            owner_email=owner.get("email", ""),
            co_lecturer_count=len(c.get("co_lecturers") or []),
        )
        items.append(item)
    return {"items": items, "total": total, "page": page, "limit": limit}


class AdminCourseCreate(CourseCreate):
    owner_email: EmailStr


@router.post("/courses", status_code=status.HTTP_201_CREATED)
async def create_course_for_owner(
    payload: AdminCourseCreate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    admin: dict = Depends(admin_only),
):
    owner = await _staff_by_email(db, payload.owner_email)
    now = utcnow()
    doc = {
        **payload.model_dump(exclude={"owner_email"}),
        "lecturer_id": owner["_id"],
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
        raise HTTPException(status_code=409, detail=f"Course code {payload.code} already exists")
    if owner["_id"] != admin["_id"]:
        await notify_users(
            db,
            [owner["_id"]],
            type="course",
            title=f"You now own {payload.code}",
            body=payload.title,
            link=f"/lecturer/courses/{result.inserted_id}",
            course_id=result.inserted_id,
        )
    await audit(db, admin, "course.create", "course", result.inserted_id, {"code": payload.code, "owner": owner.get("email")})
    return {"id": str(result.inserted_id)}


class OwnerTransfer(BaseModel):
    email: EmailStr
    keep_previous_as_co_lecturer: bool = True


@router.patch("/courses/{course_id}/owner")
async def transfer_owner(
    course_id: str,
    payload: OwnerTransfer,
    db: AsyncIOMotorDatabase = Depends(get_db),
    admin: dict = Depends(admin_only),
):
    course = await get_course_or_404(db, course_id)
    new_owner = await _staff_by_email(db, payload.email)
    previous = course.get("lecturer_id")
    if new_owner["_id"] == previous:
        raise HTTPException(status_code=400, detail="That user already owns this course")
    co = [c for c in (course.get("co_lecturers") or []) if c != new_owner["_id"]]
    if payload.keep_previous_as_co_lecturer and previous and previous not in co:
        co.append(previous)
    await db.courses.update_one(
        {"_id": course["_id"]}, {"$set": {"lecturer_id": new_owner["_id"], "co_lecturers": co, "updated_at": utcnow()}}
    )
    await notify_users(
        db,
        [new_owner["_id"]],
        type="course",
        title=f"You now own {course['code']}",
        link=f"/lecturer/courses/{course_id}",
        course_id=course["_id"],
    )
    await audit(db, admin, "course.transfer", "course", course["_id"], {"code": course["code"], "to": new_owner.get("email")})
    return {"message": "Ownership transferred"}


# ---------------------------------------------------------------- materials & drafts


@router.get("/materials")
async def list_all_materials(
    search: str | None = Query(None, max_length=100),
    status_filter: Literal["queued", "processing", "ready", "failed"] | None = Query(None, alias="status"),
    course_id: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    query: dict = {}
    if search and search.strip():
        query["$or"] = [{"title": _regex(search)}, {"file_name": _regex(search)}]
    if status_filter:
        query["status"] = status_filter
    if course_id:
        query["course_id"] = to_object_id(course_id)
    projection = {"cloudinary_public_id": 0, "summary": 0, "learning_objectives": 0}
    total, docs = await _paged(db.materials, query, [("created_at", -1)], page, limit, projection)
    codes, people = await asyncio.gather(
        _course_codes(db, [d.get("course_id") for d in docs]), _people(db, [d.get("uploaded_by") for d in docs])
    )
    items = []
    for d in docs:
        item = serialize_doc(d)
        item["course_code"] = codes.get(d.get("course_id"), "")
        item["uploaded_by_name"] = people.get(d.get("uploaded_by"), {}).get("name", "")
        item.setdefault("status", "ready" if d.get("is_indexed") else "queued")
        items.append(item)
    return {"items": items, "total": total, "page": page, "limit": limit}


@router.get("/drafts")
async def list_all_drafts(db: AsyncIOMotorDatabase = Depends(get_db), _: dict = Depends(admin_only)):
    projection = {"title": 1, "course_id": 1, "status": 1, "error": 1, "uploaded_by": 1, "created_at": 1, "progress": 1}
    docs = await db.material_drafts.find({}, projection).sort("created_at", -1).to_list(length=200)
    codes, people = await asyncio.gather(
        _course_codes(db, [d.get("course_id") for d in docs]), _people(db, [d.get("uploaded_by") for d in docs])
    )
    out = []
    for d in docs:
        item = serialize_doc(d)
        item["course_code"] = codes.get(d.get("course_id"), "")
        item["uploaded_by_name"] = people.get(d.get("uploaded_by"), {}).get("name", "")
        out.append(item)
    return out


# ---------------------------------------------------------------- AI conversations


@router.get("/conversations")
async def list_conversations(
    search: str | None = Query(None, max_length=200),
    filter: Literal["all", "needs_review", "downvoted", "unanswered", "verified"] = "all",
    course_id: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    query: dict = {}
    if search and search.strip():
        query["$or"] = [{"question": _regex(search)}, {"answer": _regex(search)}]
    if course_id:
        query["course_id"] = to_object_id(course_id)
    query.update(
        {
            "all": {},
            "needs_review": {"needs_review": True},
            "downvoted": {"feedback": -1},
            "unanswered": {"no_results": True},
            "verified": {"verified": True},
        }[filter]
    )
    projection = {
        "question": 1,
        "answer": 1,
        "user_id": 1,
        "course_id": 1,
        "no_results": 1,
        "verified": 1,
        "feedback": 1,
        "feedback_comment": 1,
        "needs_review": 1,
        "lecturer_reply": 1,
        "created_at": 1,
    }
    total, docs = await _paged(db.chat_messages, query, [("created_at", -1)], page, limit, projection)
    codes, people = await asyncio.gather(
        _course_codes(db, [d.get("course_id") for d in docs]), _people(db, [d.get("user_id") for d in docs])
    )
    items = []
    for d in docs:
        item = serialize_doc(d)
        asker = people.get(d.get("user_id"), {})
        item.update(
            course_code=codes.get(d.get("course_id"), ""), user_name=asker.get("name", ""), user_email=asker.get("email", "")
        )
        items.append(item)
    return {"items": items, "total": total, "page": page, "limit": limit}


@router.delete("/conversations/{message_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(message_id: str, db: AsyncIOMotorDatabase = Depends(get_db), admin: dict = Depends(admin_only)):
    oid = to_object_id(message_id)
    message = await db.chat_messages.find_one_and_delete({"_id": oid})
    if not message:
        raise HTTPException(status_code=404, detail="Message not found")
    await audit(db, admin, "chat.delete", "chat_message", oid, {"question": message.get("question", "")[:120]})


# ---------------------------------------------------------------- published content


@router.get("/faqs")
async def list_all_faqs(
    search: str | None = Query(None, max_length=200),
    course_id: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    query: dict = {}
    if search and search.strip():
        query["$or"] = [{"question": _regex(search)}, {"answer": _regex(search)}]
    if course_id:
        query["course_id"] = to_object_id(course_id)
    total, docs = await _paged(db.faqs, query, [("created_at", -1)], page, limit, {"embedding": 0})
    codes = await _course_codes(db, [d.get("course_id") for d in docs])
    items = [{**serialize_doc(d), "course_code": codes.get(d.get("course_id"), "")} for d in docs]
    return {"items": items, "total": total, "page": page, "limit": limit}


@router.get("/announcements")
async def list_all_announcements(
    search: str | None = Query(None, max_length=200),
    course_id: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    query: dict = {}
    if search and search.strip():
        query["$or"] = [{"title": _regex(search)}, {"body": _regex(search)}]
    if course_id:
        query["course_id"] = to_object_id(course_id)
    total, docs = await _paged(db.announcements, query, [("created_at", -1)], page, limit)
    codes = await _course_codes(db, [d.get("course_id") for d in docs])
    items = [{**serialize_doc(d), "course_code": codes.get(d.get("course_id"), "")} for d in docs]
    return {"items": items, "total": total, "page": page, "limit": limit}


# ---------------------------------------------------------------- broadcast


class Broadcast(BaseModel):
    title: str = Field(..., min_length=3, max_length=200)
    body: str = Field("", max_length=500)
    link: str = Field("", max_length=300, pattern=r"^(/[^\s]*)?$")
    audience: Literal["everyone", "students", "lecturers", "staff", "course"] = "everyone"
    course_id: str | None = None


@router.post("/broadcast")
async def broadcast(payload: Broadcast, db: AsyncIOMotorDatabase = Depends(get_db), admin: dict = Depends(admin_only)):
    query: dict = {"is_suspended": {"$ne": True}}
    course_oid = None
    if payload.audience == "students":
        query["role"] = "student"
    elif payload.audience == "lecturers":
        query["role"] = "lecturer"
    elif payload.audience == "staff":
        query["role"] = {"$in": ["lecturer", "admin"]}
    elif payload.audience == "course":
        if not payload.course_id:
            raise HTTPException(status_code=400, detail="Choose a course to send to")
        course = await get_course_or_404(db, payload.course_id)
        course_oid = course["_id"]
        query["enrolled_courses"] = course_oid
    ids = [u["_id"] async for u in db.users.find(query, {"_id": 1})]
    sent = await notify_users(
        db, ids, type="broadcast", title=payload.title, body=payload.body, link=payload.link, course_id=course_oid
    )
    await audit(
        db,
        admin,
        "notification.broadcast",
        "notification",
        None,
        {"audience": payload.audience, "title": payload.title, "sent": sent},
    )
    return {"sent": sent}


# ---------------------------------------------------------------- audit log


@router.get("/audit-logs")
async def audit_logs(
    action: str | None = Query(None, max_length=60),
    actor: str | None = Query(None, max_length=100),
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    query: dict = {}
    if action and action.strip():
        query["action"] = {"$regex": f"^{safe_regex(action)}", "$options": "i"}
    if actor and actor.strip():
        query["actor_email"] = _regex(actor)
    total, logs = await _paged(db.audit_logs, query, [("created_at", -1)], page, limit)
    return {"items": [serialize_doc(log) for log in logs], "total": total, "page": page, "limit": limit}
