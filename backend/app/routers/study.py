from datetime import timedelta

from fastapi import APIRouter, Depends, HTTPException, Query, status
from motor.motor_asyncio import AsyncIOMotorDatabase
from pymongo.errors import DuplicateKeyError

from app.config import settings
from app.core.rate_limit import limiter, study_limit
from app.dependencies import ensure_course_access, get_course_or_404, get_current_user, get_db
from app.models.material import MaterialSummaryResponse
from app.models.study import QuizCreate, QuizHistoryItem, QuizResponse, QuizSubmit, RevisitItem, StudentProgress
from app.routers.materials import get_material_or_404
from app.services import activity_service, study_service
from app.utils.helpers import serialize_doc, to_object_id, utcnow

router = APIRouter(prefix="/api/v1", tags=["study"])


async def _ready_material(db: AsyncIOMotorDatabase, material_id: str, user: dict) -> tuple[dict, dict]:
    material = await get_material_or_404(db, material_id)
    course = await get_course_or_404(db, str(material["course_id"]))
    ensure_course_access(user, course)
    if material.get("status", "ready" if material.get("is_indexed") else "") != "ready":
        raise HTTPException(status_code=409, detail="This material is still being processed")
    return material, course


@router.get("/materials/{material_id}/summary", response_model=MaterialSummaryResponse)
async def get_summary(
    material_id: str,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    material, _ = await _ready_material(db, material_id, user)
    cached = await db.material_summaries.find_one({"material_id": material["_id"]})
    if cached:
        return {**serialize_doc(cached), "material_id": material_id}

    # Generation is the expensive path, so only it counts against the rate limit.
    retry_after = await limiter.hit(f"study:{user['_id']}", settings.rate_limit_study_per_minute, 60)
    if retry_after:
        raise HTTPException(status_code=429, detail=f"Try again in {retry_after}s.", headers={"Retry-After": str(retry_after)})
    try:
        summary = await study_service.generate_summary(db, material)
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))
    doc = {"material_id": material["_id"], "course_id": material["course_id"], **summary, "created_at": utcnow()}
    try:
        await db.material_summaries.insert_one(doc)
    except DuplicateKeyError:
        doc = await db.material_summaries.find_one({"material_id": material["_id"]})
    return {**serialize_doc(doc), "material_id": material_id}


def _quiz_response(quiz: dict) -> dict:
    out = serialize_doc(quiz)
    submitted = bool(quiz.get("submitted_at"))
    answers = quiz.get("answers") or []
    questions = []
    for i, q in enumerate(quiz["questions"]):
        public = {"question": q["question"], "options": q["options"], "page": q.get("page")}
        if submitted:
            selected = answers[i] if i < len(answers) else None
            public.update(
                answer_index=q["answer_index"],
                explanation=q.get("explanation", ""),
                selected_index=selected,
                correct=selected == q["answer_index"],
            )
        questions.append(public)
    out.update(questions=questions, submitted=submitted, total=len(quiz["questions"]))
    out.pop("answers", None)
    return out


@router.post("/quizzes", response_model=QuizResponse, status_code=status.HTTP_201_CREATED)
async def create_quiz(
    payload: QuizCreate,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(study_limit),
):
    material, course = await _ready_material(db, payload.material_id, user)
    try:
        questions = await study_service.generate_quiz(
            db, material, payload.num_questions, payload.difficulty, payload.page_from, payload.page_to
        )
    except ValueError as e:
        raise HTTPException(status_code=409, detail=str(e))
    quiz = {
        "user_id": user["_id"],
        "course_id": course["_id"],
        "material_id": material["_id"],
        "material_title": material.get("title", ""),
        "file_url": material.get("file_url", ""),
        "difficulty": payload.difficulty,
        "questions": questions,
        "score": None,
        "created_at": utcnow(),
        "submitted_at": None,
    }
    result = await db.quizzes.insert_one(quiz)
    quiz["_id"] = result.inserted_id
    return _quiz_response(quiz)


async def _own_quiz(db: AsyncIOMotorDatabase, quiz_id: str, user: dict) -> dict:
    quiz = await db.quizzes.find_one({"_id": to_object_id(quiz_id), "user_id": user["_id"]})
    if not quiz:
        raise HTTPException(status_code=404, detail="Quiz not found")
    return quiz


@router.get("/quizzes/{quiz_id}", response_model=QuizResponse)
async def get_quiz(quiz_id: str, db: AsyncIOMotorDatabase = Depends(get_db), user: dict = Depends(get_current_user)):
    return _quiz_response(await _own_quiz(db, quiz_id, user))


@router.post("/quizzes/{quiz_id}/submit", response_model=QuizResponse)
async def submit_quiz(
    quiz_id: str,
    payload: QuizSubmit,
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    quiz = await _own_quiz(db, quiz_id, user)
    if quiz.get("submitted_at"):
        return _quiz_response(quiz)
    n = len(quiz["questions"])
    answers = (list(payload.answers) + [None] * n)[:n]
    score = sum(1 for a, q in zip(answers, quiz["questions"]) if a == q["answer_index"])
    now = utcnow()
    await db.quizzes.update_one(
        {"_id": quiz["_id"], "submitted_at": None},
        {"$set": {"answers": answers, "score": score, "submitted_at": now}},
    )
    quiz.update(answers=answers, score=score, submitted_at=now)
    return _quiz_response(quiz)


@router.get("/me/progress", response_model=StudentProgress)
async def my_progress(
    course_id: str | None = Query(None),
    tz_offset: int = Query(0, ge=-840, le=840, description="Minutes the student's local time is ahead of UTC"),
    db: AsyncIOMotorDatabase = Depends(get_db),
    user: dict = Depends(get_current_user),
):
    query: dict = {"user_id": user["_id"]}
    if course_id:
        query["course_id"] = to_object_id(course_id)
    submitted = (
        await db.quizzes.find(
            {**query, "submitted_at": {"$ne": None}},
            {"score": 1, "questions.page": 1, "material_id": 1, "course_id": 1, "material_title": 1, "submitted_at": 1},
        )
        .sort("submitted_at", -1)
        .to_list(length=1000)
    )
    pct = [q["score"] / len(q["questions"]) for q in submitted if q.get("questions")]

    # Latest submitted quiz per material; a low score there means "go back to this one".
    latest: dict = {}
    for q in submitted:
        if q.get("questions") and q.get("material_id") not in latest:
            latest[q.get("material_id")] = q
    weak = sorted(
        (q for q in latest.values() if q["score"] / len(q["questions"]) < activity_service.REVISIT_THRESHOLD),
        key=lambda q: q["score"] / len(q["questions"]),
    )[:5]

    # Study activity over the calendar window, bucketed by the student's local day.
    now = utcnow()
    since = now - timedelta(days=activity_service.ACTIVITY_DAYS + 1)
    window = {**query, "created_at": {"$gte": since}}
    question_times = [m["created_at"] async for m in db.chat_messages.find(window, {"created_at": 1})]
    quiz_times = [q["created_at"] async for q in db.quizzes.find(window, {"created_at": 1})]
    questions_by_day = activity_service.daily_counts(question_times, tz_offset)
    quizzes_by_day = activity_service.daily_counts(quiz_times, tz_offset)
    today = activity_service.local_day(now, tz_offset)
    activity = activity_service.build_activity(questions_by_day, quizzes_by_day, today)
    active = {d["date"] for d in activity if d["questions"] or d["quizzes"]}
    current_streak, longest_streak = activity_service.streaks(active, today)
    recent = (
        await db.quizzes.find(
            query, {"questions.question": 1, "course_id": 1, "material_title": 1, "score": 1, "created_at": 1, "submitted_at": 1}
        )
        .sort("created_at", -1)
        .limit(8)
        .to_list(length=8)
    )
    course_ids = list({q["course_id"] for q in [*recent, *weak]})
    codes = {c["_id"]: c["code"] async for c in db.courses.find({"_id": {"$in": course_ids}}, {"code": 1})}
    asked = await db.chat_messages.count_documents(query)
    recent_items: list[QuizHistoryItem] = [
        QuizHistoryItem(
            id=str(q["_id"]),
            course_id=str(q["course_id"]),
            course_code=codes.get(q["course_id"], ""),
            material_title=q.get("material_title", ""),
            score=q.get("score"),
            total=len(q.get("questions", [])),
            submitted=bool(q.get("submitted_at")),
            created_at=q["created_at"],
        )
        for q in recent
    ]
    return StudentProgress(
        quizzes_taken=len(submitted),
        average_score_pct=round(sum(pct) / len(pct) * 100, 1) if pct else None,
        questions_asked=asked,
        recent_quizzes=recent_items,
        activity=activity,
        active_days=len(active),
        current_streak=current_streak,
        longest_streak=longest_streak,
        to_revisit=[
            RevisitItem(
                material_id=str(q["material_id"]),
                course_id=str(q["course_id"]),
                course_code=codes.get(q["course_id"], ""),
                material_title=q.get("material_title", ""),
                quiz_id=str(q["_id"]),
                score_pct=round(q["score"] / len(q["questions"]) * 100, 1),
            )
            for q in weak
        ],
    )
