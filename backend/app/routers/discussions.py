"""Community Q&A: students and lecturers ask questions, answer them, vote and accept answers."""

import asyncio
import logging

from bson import ObjectId
from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo import ReturnDocument
from pymongo.errors import DuplicateKeyError

from app.core.rate_limit import community_limit
from app.dependencies import can_manage_course, get_course_or_404, get_current_user, get_db, is_staff
from app.models.discussion import (
    AnswerCreate,
    AnswerResponse,
    AnswerUpdate,
    CloseRequest,
    DiscussionSort,
    DiscussionStats,
    QuestionCreate,
    QuestionDetail,
    QuestionListResponse,
    QuestionSummary,
    QuestionUpdate,
    TagCount,
    VoteRequest,
    VoteResponse,
)
from app.services.notification_service import audit, notify_users
from app.utils.helpers import excerpt, full_name, safe_regex, to_object_id, utcnow

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/v1", tags=["discussions"])

# Reputation earned by a post's author for each vote they receive.
REP_UPVOTE = {"question": 5, "answer": 10}
REP_DOWNVOTE = -2
REP_ACCEPTED = 15


def question_link(question_id) -> str:
    return f"/community/questions/{question_id}"


# ------------------------------------------------------------------- helpers


async def _get_question(db: AsyncIOMotorDatabase, question_id: str) -> dict:
    q = await db.questions.find_one({"_id": to_object_id(question_id)})
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found")
    return q


async def _get_answer(db: AsyncIOMotorDatabase, answer_id: str) -> dict:
    a = await db.answers.find_one({"_id": to_object_id(answer_id)})
    if not a:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer not found")
    return a


async def _course_of(db: AsyncIOMotorDatabase, question: dict) -> dict | None:
    if not question.get("course_id"):
        return None
    return await db.courses.find_one({"_id": question["course_id"]}, {"code": 1, "lecturer_id": 1, "co_lecturers": 1})


def _can_moderate(user: dict, course: dict | None) -> bool:
    """Admins moderate everything; course staff moderate their course; lecturers moderate general questions."""
    if user.get("role") == "admin":
        return True
    if course:
        return can_manage_course(user, course)
    return user.get("role") == "lecturer"


def _display_name(u: dict | None) -> str:
    if not u:
        return "Deleted user"
    name = full_name(u)
    if name:
        return name
    return "Lecturer" if u.get("role") in ("lecturer", "admin") else "Student"


async def _authors(db: AsyncIOMotorDatabase, ids) -> dict[ObjectId, dict]:
    ids = list({i for i in ids if i})
    if not ids:
        return {}
    users = db.users.find({"_id": {"$in": ids}}, {"first_name": 1, "last_name": 1, "role": 1, "reputation": 1})
    return {u["_id"]: u async for u in users}


def _author(doc: dict, users: dict[ObjectId, dict]) -> dict:
    if doc.get("anonymous"):
        return {"name": "Anonymous student", "role": "student", "reputation": 0, "anonymous": True}
    u = users.get(doc.get("author_id"))
    return {
        "name": _display_name(u),
        "role": (u or {}).get("role", "student"),
        "reputation": max(0, int((u or {}).get("reputation", 0))),
        "anonymous": False,
    }


async def _course_codes(db: AsyncIOMotorDatabase, docs: list[dict]) -> dict[ObjectId, str]:
    ids = list({d["course_id"] for d in docs if d.get("course_id")})
    if not ids:
        return {}
    return {c["_id"]: c.get("code", "") async for c in db.courses.find({"_id": {"$in": ids}}, {"code": 1})}


def _summary(q: dict, user: dict, users: dict, codes: dict) -> dict:
    return {
        "id": str(q["_id"]),
        "title": q["title"],
        "excerpt": excerpt(q.get("body", "")),
        "tags": q.get("tags", []),
        "course_id": str(q["course_id"]) if q.get("course_id") else None,
        "course_code": codes.get(q.get("course_id"), ""),
        "author": _author(q, users),
        "score": q.get("score", 0),
        "answer_count": q.get("answer_count", 0),
        "view_count": q.get("view_count", 0),
        "has_accepted": bool(q.get("accepted_answer_id")),
        "has_staff_answer": q.get("staff_answer_count", 0) > 0,
        "is_closed": bool(q.get("is_closed")),
        "is_mine": q.get("author_id") == user["_id"],
        "last_activity_at": q.get("last_activity_at") or q["created_at"],
        "created_at": q["created_at"],
    }


async def _summaries(db: AsyncIOMotorDatabase, docs: list[dict], user: dict) -> list[dict]:
    users, codes = await asyncio.gather(_authors(db, [d.get("author_id") for d in docs]), _course_codes(db, docs))
    return [_summary(d, user, users, codes) for d in docs]


async def _with_search(db: AsyncIOMotorDatabase, query: dict, term: str | None) -> dict:
    """Use the full-text index when available; fall back to a case-insensitive regex."""
    if not term or not term.strip():
        return query
    text_query = {**query, "$text": {"$search": term.strip()[:200]}}
    try:
        await db.questions.find_one(text_query, {"_id": 1})
        return text_query
    except Exception:  # no text index (fresh DB before start-up, or mongomock in tests)
        pattern = safe_regex(term)
        return {
            **query,
            "$or": [
                {"title": {"$regex": pattern, "$options": "i"}},
                {"body": {"$regex": pattern, "$options": "i"}},
                {"tags": term.strip().lower()},
            ],
        }


async def _my_votes(db: AsyncIOMotorDatabase, user: dict, target_type: str, ids: list[ObjectId]) -> dict[ObjectId, int]:
    if not ids:
        return {}
    cursor = db.votes.find({"user_id": user["_id"], "target_type": target_type, "target_id": {"$in": ids}})
    return {v["target_id"]: v["value"] async for v in cursor}


async def _bump_rep(db: AsyncIOMotorDatabase, user_id: ObjectId | None, delta: int) -> None:
    if user_id and delta:
        await db.users.update_one({"_id": user_id}, {"$inc": {"reputation": delta}})


def _rep_for(value: int, target_type: str) -> int:
    return REP_UPVOTE[target_type] if value == 1 else REP_DOWNVOTE if value == -1 else 0


async def _cast_vote(db: AsyncIOMotorDatabase, user: dict, target_type: str, target: dict, value: int) -> dict:
    if target.get("author_id") == user["_id"]:
        raise HTTPException(status_code=403, detail="You can't vote on your own post")
    key = {"user_id": user["_id"], "target_type": target_type, "target_id": target["_id"]}
    now = utcnow()
    if value == 0:
        previous = await db.votes.find_one_and_delete(key)
    else:
        previous = await db.votes.find_one_and_update(
            key,
            {"$set": {"value": value, "updated_at": now}, "$setOnInsert": {"created_at": now}},
            upsert=True,
            return_document=ReturnDocument.BEFORE,
        )
    old = previous["value"] if previous else 0
    collection = db.questions if target_type == "question" else db.answers
    if value == old:
        return {"score": target.get("score", 0), "my_vote": value}
    updated = await collection.find_one_and_update(
        {"_id": target["_id"]}, {"$inc": {"score": value - old}}, return_document=ReturnDocument.AFTER
    )
    await _bump_rep(db, target.get("author_id"), _rep_for(value, target_type) - _rep_for(old, target_type))
    return {"score": (updated or target).get("score", 0), "my_vote": value}


async def _touch(db: AsyncIOMotorDatabase, question_id: ObjectId, inc: dict | None = None, **fields) -> None:
    update: dict = {"$set": {"last_activity_at": utcnow(), **fields}}
    if inc:
        update["$inc"] = inc
    await db.questions.update_one({"_id": question_id}, update)


def _answer_response(a: dict, user: dict, users: dict, votes: dict, moderator: bool) -> dict:
    mine = a.get("author_id") == user["_id"]
    return {
        "id": str(a["_id"]),
        "question_id": str(a["question_id"]),
        "body": a["body"],
        "author": _author(a, users),
        "score": a.get("score", 0),
        "my_vote": votes.get(a["_id"], 0),
        "is_accepted": bool(a.get("is_accepted")),
        "is_mine": mine,
        "can_edit": mine or moderator,
        "created_at": a["created_at"],
        "edited_at": a.get("edited_at"),
    }


async def _detail(db: AsyncIOMotorDatabase, q: dict, user: dict) -> dict:
    course = await _course_of(db, q)
    moderator = _can_moderate(user, course)
    answers = (
        await db.answers.find({"question_id": q["_id"]})
        .sort([("is_accepted", -1), ("score", -1), ("created_at", 1)])
        .to_list(length=500)
    )
    users, q_votes, a_votes = await asyncio.gather(
        _authors(db, [q.get("author_id")] + [a.get("author_id") for a in answers]),
        _my_votes(db, user, "question", [q["_id"]]),
        _my_votes(db, user, "answer", [a["_id"] for a in answers]),
    )
    codes = {course["_id"]: course.get("code", "")} if course else {}
    mine = q.get("author_id") == user["_id"]
    return {
        **_summary(q, user, users, codes),
        "body": q["body"],
        "my_vote": q_votes.get(q["_id"], 0),
        "can_edit": mine or moderator,
        "can_accept": mine or moderator,
        "can_moderate": moderator,
        "close_reason": q.get("close_reason", ""),
        "edited_at": q.get("edited_at"),
        "answers": [_answer_response(a, user, users, a_votes, moderator) for a in answers],
    }


# ----------------------------------------------------------------- questions

_LIST_FIELDS = (
    "title",
    "tags",
    "course_id",
    "author_id",
    "anonymous",
    "score",
    "answer_count",
    "view_count",
    "accepted_answer_id",
    "staff_answer_count",
    "is_closed",
    "last_activity_at",
    "created_at",
)


@router.get("/discussions", response_model=QuestionListResponse)
async def list_questions(
    search: str | None = Query(None, max_length=200),
    course_id: str | None = None,
    tag: str | None = Query(None, max_length=24),
    sort: DiscussionSort = "active",
    mine: bool = False,
    page: int = Query(1, ge=1),
    limit: int = Query(20, ge=1, le=50),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    query: dict = {}
    if course_id:
        query["course_id"] = to_object_id(course_id)
    if tag:
        query["tags"] = tag.strip().lower()
    if mine:
        query["author_id"] = user["_id"]
    if sort == "unanswered":
        query["answer_count"] = 0
        query["is_closed"] = {"$ne": True}
    query = await _with_search(db, query, search)

    order = {
        "active": [("last_activity_at", -1)],
        "newest": [("created_at", -1)],
        "votes": [("score", -1), ("answer_count", -1), ("created_at", -1)],
        "unanswered": [("created_at", -1)],
    }[sort]
    skip = (page - 1) * limit
    total, docs = await asyncio.gather(
        db.questions.count_documents(query),
        db.questions.find(query, {"body": 1, **{k: 1 for k in _LIST_FIELDS}})
        .sort(order)
        .skip(skip)
        .limit(limit)
        .to_list(length=limit),
    )
    return {"items": await _summaries(db, docs, user), "total": total, "page": page, "limit": limit}


@router.get("/discussions/stats", response_model=DiscussionStats)
async def discussion_stats(
    course_id: str | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    base: dict = {"course_id": to_object_id(course_id)} if course_id else {}
    total, unanswered, mine = await asyncio.gather(
        db.questions.count_documents(base),
        db.questions.count_documents({**base, "answer_count": 0, "is_closed": {"$ne": True}}),
        db.questions.count_documents({**base, "author_id": user["_id"]}),
    )
    return {"total": total, "unanswered": unanswered, "mine": mine}


@router.get("/discussions/tags", response_model=list[TagCount])
async def popular_tags(
    course_id: str | None = None,
    limit: int = Query(20, ge=1, le=50),
    db: AsyncIOMotorDatabase = Depends(get_db),
    _: dict = Depends(get_current_user),
):
    match: dict = {"tags.0": {"$exists": True}}
    if course_id:
        match["course_id"] = to_object_id(course_id)
    rows = await db.questions.aggregate(
        [
            {"$match": match},
            {"$unwind": "$tags"},
            {"$group": {"_id": "$tags", "count": {"$sum": 1}}},
            {"$sort": {"count": -1, "_id": 1}},
            {"$limit": limit},
        ]
    ).to_list(length=limit)
    return [{"tag": r["_id"], "count": r["count"]} for r in rows]


@router.get("/discussions/similar", response_model=list[QuestionSummary])
async def similar_questions(
    q: str = Query(..., min_length=3, max_length=200),
    course_id: str | None = None,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Possible duplicates, shown while a student types a new question's title."""
    base: dict = {"course_id": to_object_id(course_id)} if course_id else {}
    try:
        docs = (
            await db.questions.find({**base, "$text": {"$search": q}}, {"score_text": {"$meta": "textScore"}})
            .sort([("score_text", {"$meta": "textScore"})])
            .limit(5)
            .to_list(length=5)
        )
    except Exception:
        words = [w for w in q.split() if len(w) > 3][:4]
        if not words:
            return []
        pattern = "|".join(safe_regex(w, 40) for w in words)
        docs = (
            await db.questions.find({**base, "title": {"$regex": pattern, "$options": "i"}})
            .sort("score", -1)
            .limit(5)
            .to_list(length=5)
        )
    return await _summaries(db, docs, user)


@router.post("/discussions", response_model=QuestionDetail, status_code=status.HTTP_201_CREATED)
async def ask_question(
    payload: QuestionCreate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(community_limit),
):
    course = await get_course_or_404(db, payload.course_id) if payload.course_id else None
    now = utcnow()
    doc = {
        "title": payload.title.strip(),
        "body": payload.body.strip(),
        "tags": payload.tags,
        "course_id": course["_id"] if course else None,
        "author_id": user["_id"],
        # Anonymity is for students who are shy about asking; staff always post under their name.
        "anonymous": payload.anonymous and not is_staff(user),
        "score": 0,
        "answer_count": 0,
        "staff_answer_count": 0,
        "view_count": 0,
        "accepted_answer_id": None,
        "is_closed": False,
        "last_activity_at": now,
        "created_at": now,
        "updated_at": now,
    }
    result = await db.questions.insert_one(doc)
    doc["_id"] = result.inserted_id

    if course:
        staff = [course.get("lecturer_id"), *(course.get("co_lecturers") or [])]
        await notify_users(
            db,
            [s for s in staff if s and s != user["_id"]],
            type="discussion",
            title=f"New question in {course['code']}",
            body=doc["title"],
            link=question_link(doc["_id"]),
            course_id=course["_id"],
        )
    return await _detail(db, doc, user)


@router.get("/discussions/{question_id}", response_model=QuestionDetail)
async def get_question(
    question_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    q = await _get_question(db, question_id)
    if q.get("author_id") != user["_id"]:
        # One view per person, however often the page is refreshed.
        try:
            seen = await db.question_views.update_one(
                {"question_id": q["_id"], "user_id": user["_id"]},
                {"$setOnInsert": {"created_at": utcnow()}},
                upsert=True,
            )
            if seen.upserted_id is not None:
                q = await db.questions.find_one_and_update(
                    {"_id": q["_id"]}, {"$inc": {"view_count": 1}}, return_document=ReturnDocument.AFTER
                )
        except DuplicateKeyError:
            pass  # two concurrent first views; the unique index kept one
    return await _detail(db, q, user)


@router.patch("/discussions/{question_id}", response_model=QuestionDetail)
async def edit_question(
    question_id: str,
    payload: QuestionUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    q = await _get_question(db, question_id)
    if q.get("author_id") != user["_id"] and not _can_moderate(user, await _course_of(db, q)):
        raise HTTPException(status_code=403, detail="Only the author or a moderator can edit this question")
    update = payload.model_dump(exclude_unset=True, exclude_none=True)
    if not update:
        return await _detail(db, q, user)
    for k in ("title", "body"):
        if k in update:
            update[k] = update[k].strip()
    now = utcnow()
    update.update(updated_at=now, edited_at=now, last_activity_at=now)
    q = await db.questions.find_one_and_update({"_id": q["_id"]}, {"$set": update}, return_document=ReturnDocument.AFTER)
    return await _detail(db, q, user)


@router.delete("/discussions/{question_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_question(
    question_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    q = await _get_question(db, question_id)
    moderator = _can_moderate(user, await _course_of(db, q))
    if not moderator:
        if q.get("author_id") != user["_id"]:
            raise HTTPException(status_code=403, detail="Only the author or a moderator can delete this question")
        others = await db.answers.count_documents({"question_id": q["_id"], "author_id": {"$ne": user["_id"]}})
        if others:
            raise HTTPException(
                status_code=409,
                detail="This question has answers from others, so it can't be deleted. Edit it instead.",
            )
    answer_ids = [a["_id"] async for a in db.answers.find({"question_id": q["_id"]}, {"_id": 1})]
    await asyncio.gather(
        db.votes.delete_many({"target_type": "question", "target_id": q["_id"]}),
        db.votes.delete_many({"target_type": "answer", "target_id": {"$in": answer_ids}}),
        db.answers.delete_many({"question_id": q["_id"]}),
        db.question_views.delete_many({"question_id": q["_id"]}),
    )
    await db.questions.delete_one({"_id": q["_id"]})
    if moderator and q.get("author_id") != user["_id"]:
        await audit(db, user, "discussion.delete", "question", q["_id"], {"title": q["title"]})


@router.post("/discussions/{question_id}/vote", response_model=VoteResponse)
async def vote_question(
    question_id: str,
    payload: VoteRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    return await _cast_vote(db, user, "question", await _get_question(db, question_id), payload.value)


@router.post("/discussions/{question_id}/close", response_model=QuestionDetail)
async def close_question(
    question_id: str,
    payload: CloseRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    q = await _get_question(db, question_id)
    if not _can_moderate(user, await _course_of(db, q)):
        raise HTTPException(status_code=403, detail="Only moderators can close questions")
    q = await db.questions.find_one_and_update(
        {"_id": q["_id"]},
        {"$set": {"is_closed": payload.closed, "close_reason": payload.reason.strip() if payload.closed else ""}},
        return_document=ReturnDocument.AFTER,
    )
    await audit(db, user, "discussion.close" if payload.closed else "discussion.reopen", "question", q["_id"], {})
    return await _detail(db, q, user)


# ------------------------------------------------------------------- answers


@router.post("/discussions/{question_id}/answers", response_model=AnswerResponse, status_code=status.HTTP_201_CREATED)
async def post_answer(
    question_id: str,
    payload: AnswerCreate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(community_limit),
):
    q = await _get_question(db, question_id)
    if q.get("is_closed"):
        raise HTTPException(status_code=409, detail="This question is closed to new answers")
    now = utcnow()
    staff = is_staff(user)
    doc = {
        "question_id": q["_id"],
        "body": payload.body.strip(),
        "author_id": user["_id"],
        "author_is_staff": staff,
        "score": 0,
        "is_accepted": False,
        "created_at": now,
        "updated_at": now,
    }
    result = await db.answers.insert_one(doc)
    doc["_id"] = result.inserted_id
    await _touch(db, q["_id"], {"answer_count": 1, "staff_answer_count": 1 if staff else 0})

    if q.get("author_id") and q["author_id"] != user["_id"]:
        who = "Your lecturer" if staff else full_name(user) or "Someone"
        await notify_users(
            db,
            [q["author_id"]],
            type="discussion",
            title=f"{who} answered your question",
            body=q["title"],
            link=f"{question_link(q['_id'])}#answer-{doc['_id']}",
            course_id=q.get("course_id"),
        )
    users = await _authors(db, [user["_id"]])
    return _answer_response(doc, user, users, {}, _can_moderate(user, await _course_of(db, q)))


async def _answer_context(db: AsyncIOMotorDatabase, answer_id: str, user: dict) -> tuple[dict, dict, bool]:
    a = await _get_answer(db, answer_id)
    q = await _get_question(db, str(a["question_id"]))
    return a, q, _can_moderate(user, await _course_of(db, q))


@router.patch("/answers/{answer_id}", response_model=AnswerResponse)
async def edit_answer(
    answer_id: str,
    payload: AnswerUpdate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    a, q, moderator = await _answer_context(db, answer_id, user)
    if a.get("author_id") != user["_id"] and not moderator:
        raise HTTPException(status_code=403, detail="Only the author or a moderator can edit this answer")
    now = utcnow()
    a = await db.answers.find_one_and_update(
        {"_id": a["_id"]},
        {"$set": {"body": payload.body.strip(), "updated_at": now, "edited_at": now}},
        return_document=ReturnDocument.AFTER,
    )
    await _touch(db, q["_id"])
    users = await _authors(db, [a.get("author_id")])
    votes = await _my_votes(db, user, "answer", [a["_id"]])
    return _answer_response(a, user, users, votes, moderator)


@router.delete("/answers/{answer_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_answer(
    answer_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    a, q, moderator = await _answer_context(db, answer_id, user)
    if a.get("author_id") != user["_id"] and not moderator:
        raise HTTPException(status_code=403, detail="Only the author or a moderator can delete this answer")
    await db.answers.delete_one({"_id": a["_id"]})
    await db.votes.delete_many({"target_type": "answer", "target_id": a["_id"]})
    inc = {"answer_count": -1, "staff_answer_count": -1 if a.get("author_is_staff") else 0}
    fields = {"accepted_answer_id": None} if a.get("is_accepted") else {}
    await db.questions.update_one({"_id": q["_id"]}, {"$inc": inc, "$set": fields} if fields else {"$inc": inc})
    if moderator and a.get("author_id") != user["_id"]:
        await audit(db, user, "discussion.answer.delete", "answer", a["_id"], {"question_id": str(q["_id"])})


@router.post("/answers/{answer_id}/vote", response_model=VoteResponse)
async def vote_answer(
    answer_id: str,
    payload: VoteRequest,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    return await _cast_vote(db, user, "answer", await _get_answer(db, answer_id), payload.value)


@router.post("/answers/{answer_id}/accept", response_model=QuestionDetail)
async def accept_answer(
    answer_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    """Toggle the accepted answer. Only the asker or a moderator can accept."""
    a, q, moderator = await _answer_context(db, answer_id, user)
    if q.get("author_id") != user["_id"] and not moderator:
        raise HTTPException(status_code=403, detail="Only the person who asked can accept an answer")

    asker = q.get("author_id")
    previous_id = q.get("accepted_answer_id")
    if previous_id:
        previous = await db.answers.find_one_and_update({"_id": previous_id}, {"$set": {"is_accepted": False}})
        if previous and previous.get("author_id") != asker:
            await _bump_rep(db, previous.get("author_id"), -REP_ACCEPTED)

    accepting = previous_id != a["_id"]
    if accepting:
        await db.answers.update_one({"_id": a["_id"]}, {"$set": {"is_accepted": True}})
        if a.get("author_id") != asker:
            await _bump_rep(db, a.get("author_id"), REP_ACCEPTED)
            await notify_users(
                db,
                [a["author_id"]],
                type="discussion",
                title="Your answer was accepted",
                body=q["title"],
                link=f"{question_link(q['_id'])}#answer-{a['_id']}",
                course_id=q.get("course_id"),
            )
    await _touch(db, q["_id"], accepted_answer_id=a["_id"] if accepting else None)
    return await _detail(db, await _get_question(db, str(q["_id"])), user)
