import logging

from fastapi import APIRouter, Depends, HTTPException, Request, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument
from svix.webhooks import Webhook, WebhookVerificationError

from app.config import settings
from app.dependencies import get_current_user, get_db
from app.models.user import UserResponse, UserUpdate
from app.services.auth_service import profile_from_clerk
from app.utils.helpers import serialize_doc, serialize_docs, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1/auth", tags=["auth"])


@router.get("/me", response_model=UserResponse)
async def get_me(user: dict = Depends(get_current_user)):
    return serialize_doc(user)


@router.patch("/me", response_model=UserResponse)
async def update_me(
    payload: UserUpdate,
    user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    update_data = {k: v.strip() if isinstance(v, str) else v for k, v in payload.model_dump(exclude_unset=True).items()}
    if not update_data:
        return serialize_doc(user)
    update_data["updated_at"] = utcnow()
    updated = await db.users.find_one_and_update(
        {"_id": user["_id"]}, {"$set": update_data}, return_document=ReturnDocument.AFTER
    )
    return serialize_doc(updated)


@router.get("/me/export")
async def export_my_data(
    user: dict = Depends(get_current_user),
    db: AsyncIOMotorDatabase = Depends(get_db),
):
    """Everything we store about the caller, as JSON (data-portability request)."""
    uid = user["_id"]
    chats = await db.chat_messages.find({"user_id": uid}, {"citations": 0}).to_list(length=10_000)
    quizzes = await db.quizzes.find({"user_id": uid}).to_list(length=2_000)
    searches = await db.assignment_searches.find({"user_id": uid}).to_list(length=5_000)
    questions = await db.questions.find({"author_id": uid}).to_list(length=5_000)
    answers = await db.answers.find({"author_id": uid}).to_list(length=5_000)
    return {
        "exported_at": utcnow(),
        "profile": serialize_doc(user),
        "chat_messages": serialize_docs(chats),
        "quizzes": serialize_docs(quizzes),
        "assignment_searches": serialize_docs(searches),
        "community_questions": serialize_docs(questions),
        "community_answers": serialize_docs(answers),
    }


async def delete_user_data(db: AsyncIOMotorDatabase, user: dict) -> None:
    uid = user["_id"]
    for course_id in user.get("enrolled_courses", []):
        await db.courses.update_one({"_id": course_id, "student_count": {"$gt": 0}}, {"$inc": {"student_count": -1}})
    await db.chat_messages.delete_many({"user_id": uid})
    await db.quizzes.delete_many({"user_id": uid})
    await db.assignment_searches.delete_many({"user_id": uid})
    await db.notifications.delete_many({"user_id": uid})
    # Community posts stay (others' answers depend on them) and show as "Deleted user".
    await db.votes.delete_many({"user_id": uid})
    await db.question_views.delete_many({"user_id": uid})
    await db.users.delete_one({"_id": uid})


@router.post("/webhook", include_in_schema=False)
async def clerk_webhook(request: Request, db: AsyncIOMotorDatabase = Depends(get_db)):
    body = await request.body()
    if settings.clerk_webhook_secret:
        try:
            event = Webhook(settings.clerk_webhook_secret).verify(body, dict(request.headers))
        except WebhookVerificationError:
            raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid webhook signature")
    elif settings.is_production:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Webhook secret not configured")
    else:
        logger.warning("CLERK_WEBHOOK_SECRET not set: accepting unsigned webhook (development only)")
        event = await request.json()

    event_type = event.get("type", "")
    data = event.get("data", {}) or {}
    clerk_id = data.get("id", "")
    if not clerk_id:
        return {"status": "ignored"}

    if event_type in ("user.created", "user.updated"):
        profile = profile_from_clerk(data)
        now = utcnow()
        role_on_insert = "admin" if profile["email"] in settings.admin_email_set else "student"
        await db.users.update_one(
            {"clerk_id": clerk_id},
            {
                "$set": {**profile, "updated_at": now},
                "$setOnInsert": {
                    "clerk_id": clerk_id,
                    "role": role_on_insert,
                    "enrolled_courses": [],
                    "created_at": now,
                },
            },
            upsert=True,
        )
    elif event_type == "user.deleted":
        user = await db.users.find_one({"clerk_id": clerk_id})
        if user:
            await delete_user_data(db, user)
            logger.info("Deleted data for Clerk user %s", clerk_id)

    return {"status": "ok"}
