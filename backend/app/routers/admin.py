import asyncio
from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.dependencies import get_db, require_role
from app.models.user import RoleUpdate, SuspensionUpdate, UserListResponse, UserResponse
from app.services.notification_service import audit, notify_users
from app.utils.helpers import safe_regex, serialize_doc, to_object_id, utcnow

router = APIRouter(prefix="/api/v1/admin", tags=["admin"])

admin_only = require_role("admin")


@router.get("/stats")
async def platform_stats(db: AsyncIOMotorDatabase = Depends(get_db), _: dict = Depends(admin_only)):
    week_ago = utcnow() - timedelta(days=7)
    (
        users,
        students,
        lecturers,
        courses,
        materials,
        failed,
        questions,
        questions_week,
        unanswered_week,
        active,
    ) = await asyncio.gather(
        db.users.count_documents({}),
        db.users.count_documents({"role": "student"}),
        db.users.count_documents({"role": "lecturer"}),
        db.courses.count_documents({}),
        db.materials.count_documents({}),
        db.materials.count_documents({"status": "failed"}),
        db.chat_messages.count_documents({}),
        db.chat_messages.count_documents({"created_at": {"$gte": week_ago}}),
        db.chat_messages.count_documents({"created_at": {"$gte": week_ago}, "no_results": True}),
        db.users.count_documents({"last_seen_at": {"$gte": week_ago}}),
    )
    return {
        "users": users,
        "students": students,
        "lecturers": lecturers,
        "courses": courses,
        "materials": materials,
        "failed_materials": failed,
        "questions": questions,
        "questions_last_7d": questions_week,
        "unanswered_last_7d": unanswered_week,
        "active_users_last_7d": active,
    }


@router.get("/users", response_model=UserListResponse)
async def list_users(
    search: str | None = Query(None, max_length=100),
    role: str | None = None,
    page: int = Query(1, ge=1),
    limit: int = Query(25, ge=1, le=100),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    query: dict = {}
    if search and search.strip():
        pattern = safe_regex(search)
        query["$or"] = [
            {"email": {"$regex": pattern, "$options": "i"}},
            {"first_name": {"$regex": pattern, "$options": "i"}},
            {"last_name": {"$regex": pattern, "$options": "i"}},
            {"student_id": {"$regex": pattern, "$options": "i"}},
        ]
    if role:
        query["role"] = role
    total, users = await asyncio.gather(
        db.users.count_documents(query),
        db.users.find(query).sort("created_at", -1).skip((page - 1) * limit).limit(limit).to_list(length=limit),
    )
    return {"items": [serialize_doc(u) for u in users], "total": total, "page": page, "limit": limit}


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
    target = await db.users.find_one({"_id": oid})
    if not target:
        raise HTTPException(status_code=404, detail="User not found")
    if target.get("role") == "admin" and payload.role != "admin":
        if await db.users.count_documents({"role": "admin"}) <= 1:
            raise HTTPException(status_code=400, detail="At least one admin must remain")
    updated = await db.users.find_one_and_update(
        {"_id": oid}, {"$set": {"role": payload.role, "updated_at": utcnow()}}, return_document=ReturnDocument.AFTER
    )
    if target.get("role") != payload.role:
        await audit(db, admin, "user.role_change", "user", oid, {"from": target.get("role"), "to": payload.role})
        await notify_users(db, [oid], type="account", title=f"Your role is now {payload.role}", link="/dashboard")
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


@router.get("/audit-logs")
async def audit_logs(
    page: int = Query(1, ge=1),
    limit: int = Query(50, ge=1, le=200),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(admin_only),
):
    logs = await db.audit_logs.find().sort("created_at", -1).skip((page - 1) * limit).limit(limit).to_list(length=limit)
    return [serialize_doc(log) for log in logs]
