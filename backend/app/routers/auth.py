from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase

from app.dependencies import get_current_user, get_db
from app.models.user import UserResponse, UserUpdate
from app.services.auth_service import verify_clerk_token
from app.utils.helpers import serialize_doc

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.get("/me", response_model=UserResponse)
async def get_me(
    user: dict = Depends(get_current_user),
):
    return serialize_doc(user)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    payload: UserUpdate,
    user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    update_data = {k: v for k, v in payload.model_dump().items() if v is not None}
    if not update_data:
        return serialize_doc(user)

    update_data["updated_at"] = datetime.now(timezone.utc)
    await db.users.update_one({"_id": user["_id"]}, {"$set": update_data})
    updated = await db.users.find_one({"_id": user["_id"]})
    return serialize_doc(updated)


@router.post("/webhook")
async def clerk_webhook(
    request: Request,
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    body = await request.json()
    event_type = body.get("type", "")
    data = body.get("data", {})

    if event_type == "user.created":
        email = ""
        email_addresses = data.get("email_addresses", [])
        if email_addresses:
            email = email_addresses[0].get("email_address", "")

        user_doc = {
            "clerk_id": data.get("id", ""),
            "email": email,
            "first_name": data.get("first_name", "") or "",
            "last_name": data.get("last_name", "") or "",
            "role": "student",
            "avatar_url": data.get("image_url"),
            "enrolled_courses": [],
            "created_at": datetime.now(timezone.utc),
            "updated_at": datetime.now(timezone.utc),
        }
        existing = await db.users.find_one({"clerk_id": user_doc["clerk_id"]})
        if not existing:
            await db.users.insert_one(user_doc)

    elif event_type == "user.updated":
        email = ""
        email_addresses = data.get("email_addresses", [])
        if email_addresses:
            email = email_addresses[0].get("email_address", "")

        await db.users.update_one(
            {"clerk_id": data.get("id", "")},
            {
                "$set": {
                    "email": email,
                    "first_name": data.get("first_name", "") or "",
                    "last_name": data.get("last_name", "") or "",
                    "avatar_url": data.get("image_url"),
                    "updated_at": datetime.now(timezone.utc),
                }
            },
        )

    elif event_type == "user.deleted":
        await db.users.delete_one({"clerk_id": data.get("id", "")})

    return {"status": "ok"}
