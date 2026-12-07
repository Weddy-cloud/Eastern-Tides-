import logging

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.config import settings
from app.database import get_database
from app.services.auth_service import fetch_clerk_user, profile_from_clerk, verify_clerk_token
from app.services.role_service import needs_clerk_sync, schedule_clerk_sync
from app.utils.helpers import as_utc, to_object_id, utcnow

logger = logging.getLogger(__name__)

security = HTTPBearer(auto_error=False)

STAFF_ROLES = ("lecturer", "admin")


async def get_db() -> AsyncIOMotorDatabase:
    return get_database()


async def _provision_user(db: AsyncIOMotorDatabase, clerk_id: str, payload: dict) -> dict:
    profile = {
        "email": (payload.get("email") or "").lower(),
        "first_name": payload.get("first_name", "") or "",
        "last_name": payload.get("last_name", "") or "",
        "avatar_url": None,
    }
    if not profile["email"]:
        clerk_data = await fetch_clerk_user(clerk_id)
        if clerk_data:
            profile = profile_from_clerk(clerk_data)

    now = utcnow()
    role = "admin" if profile["email"] and profile["email"] in settings.admin_email_set else "student"
    doc = {
        "clerk_id": clerk_id,
        **profile,
        "role": role,
        "enrolled_courses": [],
        "created_at": now,
        "updated_at": now,
        "last_seen_at": now,
    }
    try:
        result = await db.users.insert_one(doc)
        doc["_id"] = result.inserted_id
        logger.info("Provisioned user %s as %s", result.inserted_id, role)
        return doc
    except DuplicateKeyError:
        # Concurrent first requests (or the webhook) created the user already.
        return await db.users.find_one({"clerk_id": clerk_id})


async def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(security),
    db: AsyncIOMotorDatabase = Depends(get_db),
) -> dict:
    if credentials is None or credentials.scheme.lower() != "bearer":
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required",
            headers={"WWW-Authenticate": "Bearer"},
        )
    try:
        payload = await verify_clerk_token(credentials.credentials)
    except Exception:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired session. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    clerk_id = payload.get("sub")
    if not clerk_id:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid token payload")

    user = await db.users.find_one({"clerk_id": clerk_id})
    if not user:
        user = await _provision_user(db, clerk_id, payload)
    elif user.get("is_suspended"):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="This account has been suspended")
    else:
        updates: dict = {}
        if user.get("email") in settings.admin_email_set and user.get("role") != "admin":
            updates["role"] = "admin"
        last_seen = user.get("last_seen_at")
        now = utcnow()
        if not last_seen or (now - as_utc(last_seen)).total_seconds() > 300:
            updates["last_seen_at"] = now
            # Accounts created before profiles were fetched from Clerk have a blank email.
            if not user.get("email"):
                clerk_data = await fetch_clerk_user(clerk_id)
                if clerk_data:
                    updates.update(profile_from_clerk(clerk_data))
                    if updates.get("email") in settings.admin_email_set:
                        updates["role"] = "admin"
        if updates:
            user = await db.users.find_one_and_update(
                {"_id": user["_id"]}, {"$set": updates}, return_document=ReturnDocument.AFTER
            )
    # Roles may be edited directly in MongoDB; mirror any change to Clerk in the background.
    if needs_clerk_sync(user, payload):
        schedule_clerk_sync(db, user)
    return user


def is_staff(user: dict) -> bool:
    return user.get("role") in STAFF_ROLES


def require_role(*roles: str):
    async def _check(user: dict = Depends(get_current_user)) -> dict:
        if user.get("role") not in roles:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Insufficient permissions")
        return user

    return _check


async def get_course_or_404(db: AsyncIOMotorDatabase, course_id: str) -> dict:
    course = await db.courses.find_one({"_id": to_object_id(course_id)})
    if not course:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Course not found")
    return course


def can_manage_course(user: dict, course: dict) -> bool:
    if user.get("role") == "admin":
        return True
    if user.get("role") != "lecturer":
        return False
    return course.get("lecturer_id") == user["_id"] or user["_id"] in (course.get("co_lecturers") or [])


def ensure_can_manage(user: dict, course: dict) -> None:
    if not can_manage_course(user, course):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only this course's lecturers or an admin can do that",
        )


def is_enrolled(user: dict, course: dict) -> bool:
    return course["_id"] in (user.get("enrolled_courses") or [])


def ensure_course_access(user: dict, course: dict) -> None:
    """Students must be enrolled to use AI features of a course; staff always have access."""
    if is_staff(user) or is_enrolled(user, course):
        return
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Enroll in this course to use its study assistant",
    )
