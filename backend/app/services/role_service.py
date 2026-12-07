"""Role changes and the MongoDB → Clerk role mirror.

MongoDB `users.role` is the source of truth and is read on every request, so a role
edited directly in the database takes effect on the user's next API call. Clerk's
`public_metadata.role` is a mirror: it lets the Clerk dashboard show roles and lets a
session-token claim carry the role to the frontend. `clerk_role_synced` records the
last role successfully pushed, so a manual DB edit is detected and re-synced.
"""

import asyncio
import logging
import time

from bson import ObjectId
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument

from app.config import settings
from app.services.auth_service import push_role_to_clerk
from app.services.notification_service import audit, notify_users
from app.utils.helpers import utcnow

logger = logging.getLogger(__name__)

ROLES = ("student", "lecturer", "admin")
STAFF_HOME = "/lecturer"

_SYNC_RETRY_SECONDS = 60
_last_attempt: dict[ObjectId, float] = {}
_tasks: set[asyncio.Task] = set()


class RoleChangeError(ValueError):
    pass


def needs_clerk_sync(user: dict, token_claims: dict | None = None) -> bool:
    if not settings.clerk_role_sync or not user.get("clerk_id"):
        return False
    role = user.get("role")
    if user.get("clerk_role_synced") != role:
        return True
    # A role claim that disagrees means someone edited Clerk directly; restore the DB value.
    claim = (token_claims or {}).get("role")
    return bool(claim) and claim != role


async def sync_clerk_role(db: AsyncIOMotorDatabase, user: dict) -> bool:
    if not settings.clerk_role_sync or not user.get("clerk_id"):
        return False
    role = user.get("role", "student")
    ok = await push_role_to_clerk(user["clerk_id"], role)
    if ok:
        # Only mark synced if the role hasn't changed again while we were calling Clerk.
        await db.users.update_one(
            {"_id": user["_id"], "role": role},
            {"$set": {"clerk_role_synced": role, "clerk_role_synced_at": utcnow()}},
        )
    return ok


def schedule_clerk_sync(db: AsyncIOMotorDatabase, user: dict) -> None:
    """Fire-and-forget sync from the request path, at most once a minute per user."""
    now = time.monotonic()
    last = _last_attempt.get(user["_id"])
    if last is not None and now - last < _SYNC_RETRY_SECONDS:
        return
    _last_attempt[user["_id"]] = now
    if len(_last_attempt) > 10_000:
        _last_attempt.clear()
    task = asyncio.create_task(sync_clerk_role(db, user))
    _tasks.add(task)
    task.add_done_callback(_tasks.discard)


def reset_sync_state() -> None:
    _last_attempt.clear()


async def change_role(
    db: AsyncIOMotorDatabase,
    target: dict,
    role: str,
    *,
    actor: dict | None = None,
    source: str = "admin",
) -> dict:
    """Change a user's role, audit it, notify them and mirror it to Clerk.

    `actor` is None for changes made outside the app (the CLI); the audit log then
    records `system:<source>` as the actor.
    """
    if role not in ROLES:
        raise RoleChangeError(f"Unknown role '{role}'. Use one of: {', '.join(ROLES)}")
    previous = target.get("role")
    if previous == "admin" and role != "admin" and await db.users.count_documents({"role": "admin"}) <= 1:
        raise RoleChangeError("At least one admin must remain")

    updated = await db.users.find_one_and_update(
        {"_id": target["_id"]},
        {"$set": {"role": role, "updated_at": utcnow()}},
        return_document=ReturnDocument.AFTER,
    )
    if previous != role:
        await audit(
            db,
            actor or {"_id": None, "email": f"system:{source}"},
            "user.role_change",
            "user",
            target["_id"],
            {"from": previous, "to": role, "source": source},
        )
        await notify_users(
            db,
            [target["_id"]],
            type="account",
            title=f"Your role is now {role}",
            body="The lecturer portal is now available from the sidebar." if role in ("lecturer", "admin") else "",
            link=STAFF_HOME if role in ("lecturer", "admin") else "/dashboard",
        )
        logger.info("Role of user %s changed %s -> %s (%s)", target["_id"], previous, role, source)
    if await sync_clerk_role(db, updated):
        updated["clerk_role_synced"] = updated["role"]
    return updated
