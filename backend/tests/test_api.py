import json

import pytest

from app.routers import community as community_router
from app.routers import content as content_router
from app.routers import materials as materials_router
from app.services import rag_service

from .conftest import auth, run

PDF = b"%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF"


@pytest.fixture
def fake_ai(monkeypatch):
    """Stub out embeddings, vector search and the LLM with deterministic fakes."""
    state = {"matches": [], "answer": "Stacks are LIFO [1].", "prompts": [], "plans": []}

    async def embed_one(text):
        return [1.0, 0.0, 0.0]

    async def query_vectors(course_id, embedding, top_k=5, material_ids=None):
        return state["matches"]

    def reply(messages) -> str:
        # Like the real model: with no excerpts and no lecturer answer, it falls back to the no-answer reply.
        state["prompts"].append(messages)
        content = messages[-1]["content"]
        if "(no matching excerpts)" in content and "<lecturer_verified_answer>" not in content:
            return state.get("no_match_answer", rag_service.NO_ANSWER)
        return state["answer"]

    async def complete(messages, **kwargs):
        if kwargs.get("model"):  # query planning uses the fast model
            state["plans"].append(messages[-1]["content"])
            return state.get("plan") or messages[-1]["content"].rsplit("Latest message: ", 1)[-1]
        return reply(messages)

    async def stream(messages, **kwargs):
        for word in reply(messages).split(" "):
            yield word + " "

    monkeypatch.setattr(rag_service, "embed_one", embed_one)
    monkeypatch.setattr(rag_service, "query_vectors", query_vectors)
    monkeypatch.setattr(rag_service.llm_service, "complete", complete)
    monkeypatch.setattr(rag_service.llm_service, "stream", stream)
    monkeypatch.setattr(community_router, "embed_one", embed_one)
    return state


@pytest.fixture
def fake_storage(monkeypatch):
    calls = {"ingested": [], "deleted": [], "processed": []}

    async def upload_file(data, public_id, course_id):
        return {"secure_url": f"https://files/{public_id}.pdf", "public_id": f"et/{public_id}", "bytes": len(data)}

    async def delete_file(public_id):
        calls["deleted"].append(public_id)

    async def ingest(material_id, db, pdf_bytes=None, notify=True):
        calls["ingested"].append(material_id)

    async def remove_index(db, material):
        return None

    async def process(draft_id, db, pdf_bytes=None):
        calls["processed"].append(draft_id)

    monkeypatch.setattr(content_router, "upload_file", upload_file)
    monkeypatch.setattr(content_router, "process_draft", process)
    monkeypatch.setattr(materials_router, "delete_file", delete_file)
    monkeypatch.setattr(materials_router, "ingest_material", ingest)
    monkeypatch.setattr(materials_router, "remove_material_index", remove_index)
    return calls


def _ready_material(db, course_id, title="Lecture 1"):
    from bson import ObjectId

    from app.utils.helpers import utcnow

    oid = ObjectId()
    run(
        db.materials.insert_one(
            {
                "_id": oid,
                "course_id": ObjectId(course_id),
                "title": title,
                "type": "notes",
                "file_url": "https://files/l1.pdf",
                "file_name": "l1.pdf",
                "file_size": 10,
                "uploaded_by": ObjectId(),
                "status": "ready",
                "is_indexed": True,
                "created_at": utcnow(),
                "updated_at": utcnow(),
            }
        )
    )
    return str(oid)


# ---------------------------------------------------------------- auth


def test_requires_auth(client):
    assert client.get("/api/v1/courses").status_code == 401
    assert client.get("/api/v1/courses", headers=auth("bogus")).status_code == 401


def test_errors_have_request_id(client):
    resp = client.get("/api/v1/courses/not-an-id", headers=auth("student-token"))
    assert resp.status_code == 400
    assert resp.json()["request_id"] == resp.headers["x-request-id"]
    assert resp.headers["x-content-type-options"] == "nosniff"


def test_me_and_profile_update(client):
    resp = client.patch("/api/v1/auth/me", json={"student_id": "10912345"}, headers=auth("student-token"))
    assert resp.status_code == 200
    assert resp.json()["student_id"] == "10912345"
    assert resp.json()["role"] == "student"


# ---------------------------------------------------------------- courses


def test_student_cannot_create_course(client):
    resp = client.post(
        "/api/v1/courses",
        json={"code": "X 1", "title": "Nope", "department": "CS", "level": 100, "semester": "First"},
        headers=auth("student-token"),
    )
    assert resp.status_code == 403


def test_course_validation(client):
    resp = client.post(
        "/api/v1/courses",
        json={"code": "X", "title": "Hi", "department": "CS", "level": 50, "semester": "Third"},
        headers=auth("lecturer-token"),
    )
    assert resp.status_code == 422
    assert resp.json()["code"] == "validation_error"


def test_duplicate_course_code_conflicts(client, make_course, db):
    run(db.courses.create_index("code", unique=True))
    make_course(code="csc 201")
    resp = client.post(
        "/api/v1/courses",
        json={"code": "CSC 201", "title": "Again", "department": "CS", "level": 200, "semester": "First"},
        headers=auth("lecturer-token"),
    )
    assert resp.status_code == 409


def test_search_is_regex_safe(client, make_course):
    make_course()
    resp = client.get("/api/v1/courses", params={"search": "(.*"}, headers=auth("student-token"))
    assert resp.status_code == 200
    assert resp.json()["total"] == 0


def test_only_owner_or_admin_can_edit(client, make_course):
    course = make_course()
    url = f"/api/v1/courses/{course['id']}"
    assert client.patch(url, json={"title": "Hacked course"}, headers=auth("lecturer2-token")).status_code == 403
    assert client.patch(url, json={"title": "Hacked course"}, headers=auth("student-token")).status_code == 403
    resp = client.patch(url, json={"title": "Renamed by admin"}, headers=auth("admin-token"))
    assert resp.status_code == 200 and resp.json()["title"] == "Renamed by admin"


def test_enrollment_is_idempotent(client, make_course):
    course = make_course()
    url = f"/api/v1/courses/{course['id']}/enroll"
    client.post(url, headers=auth("student-token"))
    client.post(url, headers=auth("student-token"))
    detail = client.get(f"/api/v1/courses/{course['id']}", headers=auth("student-token")).json()
    assert detail["student_count"] == 1 and detail["is_enrolled"] is True
    client.delete(url, headers=auth("student-token"))
    client.delete(url, headers=auth("student-token"))
    assert client.get(f"/api/v1/courses/{course['id']}", headers=auth("student-token")).json()["student_count"] == 0


def test_enrolled_filter(client, make_course):
    a = make_course(code="CSC 101")
    make_course(code="CSC 102")
    client.post(f"/api/v1/courses/{a['id']}/enroll", headers=auth("student-token"))
    resp = client.get("/api/v1/courses", params={"enrolled": True}, headers=auth("student-token")).json()
    assert [c["code"] for c in resp["items"]] == ["CSC 101"]


# ---------------------------------------------------------------- materials


def test_upload_rules(client, make_course, fake_storage):
    course = make_course()
    # Uploads become drafts for review; see test_community_content.py for approval.
    url = f"/api/v1/courses/{course['id']}/drafts"
    form = {"title": "Lecture 1", "type": "notes"}

    resp = client.post(url, data=form, files={"file": ("a.pdf", PDF, "application/pdf")}, headers=auth("lecturer2-token"))
    assert resp.status_code == 403, "a lecturer must not upload to someone else's course"

    resp = client.post(url, data=form, files={"file": ("a.pdf", b"not a pdf", "application/pdf")}, headers=auth("lecturer-token"))
    assert resp.status_code == 415

    resp = client.post(url, data=form, files={"file": ("../a.pdf", PDF, "application/pdf")}, headers=auth("lecturer-token"))
    assert resp.status_code == 201, resp.text
    body = resp.json()
    assert body["status"] == "processing" and body["file_name"] == "a.pdf"
    assert fake_storage["processed"] == [body["id"]] and fake_storage["ingested"] == []


def test_delete_material_requires_ownership(client, make_course, fake_storage, db):
    course = make_course()
    material_id = _ready_material(db, course["id"])
    assert client.delete(f"/api/v1/materials/{material_id}", headers=auth("lecturer2-token")).status_code == 403
    assert client.delete(f"/api/v1/materials/{material_id}", headers=auth("lecturer-token")).status_code == 204


# ---------------------------------------------------------------- chat


def test_chat_requires_enrollment(client, make_course, fake_ai):
    course = make_course()
    resp = client.post(
        f"/api/v1/courses/{course['id']}/chat", json={"question": "What is a stack?"}, headers=auth("student-token")
    )
    assert resp.status_code == 403


def test_chat_answer_and_review_flow(client, make_course, fake_ai, db):
    course = make_course()
    cid = course["id"]
    material_id = _ready_material(db, cid)
    client.post(f"/api/v1/courses/{cid}/enroll", headers=auth("student-token"))

    # 1. A question the materials can answer.
    fake_ai["matches"] = [
        {"id": "v1", "score": 0.9, "metadata": {"material_id": material_id, "page_number": 4, "text": "A stack is LIFO."}}
    ]
    resp = client.post(
        f"/api/v1/courses/{cid}/chat", json={"question": "What is a stack?", "session_id": "s1"}, headers=auth("student-token")
    )
    assert resp.status_code == 200, resp.text
    body = resp.json()
    assert body["no_results"] is False
    assert body["sources"][0]["pages"] == [4]
    assert body["citations"][0]["file_url"] == "https://files/l1.pdf"

    # 2. A question the materials can't answer lands in the lecturer's review inbox.
    fake_ai["matches"] = []
    resp = client.post(f"/api/v1/courses/{cid}/chat", json={"question": "When is the exam?"}, headers=auth("student-token"))
    assert resp.json()["no_results"] is True

    assert client.get(f"/api/v1/courses/{cid}/review", headers=auth("student-token")).status_code == 403
    inbox = client.get(f"/api/v1/courses/{cid}/review", headers=auth("lecturer-token")).json()
    assert len(inbox) == 1 and inbox[0]["reason"] == "unanswered"

    # 3. Lecturer answers → FAQ created, student notified, inbox cleared.
    resp = client.post(
        f"/api/v1/courses/{cid}/review/resolve",
        json={"message_ids": inbox[0]["message_ids"], "answer": "Week 12, in the main hall.", "publish_to_faq": True},
        headers=auth("lecturer-token"),
    )
    assert resp.status_code == 200 and resp.json()["notified"] == 1
    assert client.get(f"/api/v1/courses/{cid}/review", headers=auth("lecturer-token")).json() == []
    faqs = client.get(f"/api/v1/courses/{cid}/faqs", headers=auth("student-token")).json()
    assert faqs[0]["answer"] == "Week 12, in the main hall."
    notes = client.get("/api/v1/notifications", headers=auth("student-token")).json()
    assert notes["unread_count"] == 1

    # 4. The same question is now answered from the verified FAQ.
    fake_ai["answer"] = "Your lecturer says week 12."
    resp = client.post(
        f"/api/v1/courses/{cid}/chat", json={"question": "When is the exam?"}, headers=auth("student-token")
    ).json()
    assert resp["verified"] is True and resp["no_results"] is False


def test_downvote_flags_for_review(client, make_course, fake_ai, db):
    course = make_course()
    cid = course["id"]
    material_id = _ready_material(db, cid)
    client.post(f"/api/v1/courses/{cid}/enroll", headers=auth("student-token"))
    fake_ai["matches"] = [{"id": "v1", "score": 0.9, "metadata": {"material_id": material_id, "page_number": 1, "text": "x"}}]
    msg = client.post(f"/api/v1/courses/{cid}/chat", json={"question": "Explain queues"}, headers=auth("student-token")).json()

    other = client.patch(
        f"/api/v1/courses/{cid}/chat/{msg['message_id']}/feedback", json={"feedback": -1}, headers=auth("student2-token")
    )
    assert other.status_code == 404, "users can only rate their own messages"

    resp = client.patch(
        f"/api/v1/courses/{cid}/chat/{msg['message_id']}/feedback",
        json={"feedback": -1, "comment": "Wrong page"},
        headers=auth("student-token"),
    )
    assert resp.status_code == 200
    inbox = client.get(f"/api/v1/courses/{cid}/review", headers=auth("lecturer-token")).json()
    assert inbox[0]["reason"] == "downvoted" and inbox[0]["feedback_comments"] == ["Wrong page"]


def test_chat_stream_emits_sse(client, make_course, fake_ai, db):
    course = make_course()
    cid = course["id"]
    material_id = _ready_material(db, cid)
    client.post(f"/api/v1/courses/{cid}/enroll", headers=auth("student-token"))
    fake_ai["matches"] = [{"id": "v1", "score": 0.9, "metadata": {"material_id": material_id, "page_number": 2, "text": "LIFO"}}]

    resp = client.post(
        f"/api/v1/courses/{cid}/chat/stream",
        json={"question": "What is a stack?", "session_id": "abc"},
        headers=auth("student-token"),
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"].startswith("text/event-stream")
    events = [block.split("\n") for block in resp.text.strip().split("\n\n")]
    names = [e[0].removeprefix("event: ") for e in events]
    assert names[0] == "status" and "meta" in names and "token" in names and names[-1] == "done"
    done = json.loads(events[-1][1].removeprefix("data: "))
    assert done["message_id"] and done["no_results"] is False

    sessions = client.get(f"/api/v1/courses/{cid}/chat/sessions", headers=auth("student-token")).json()
    assert sessions[0]["session_id"] == "abc" and sessions[0]["message_count"] == 1


def test_chat_rate_limit(client, make_course, fake_ai, monkeypatch):
    from app.core import rate_limit

    course = make_course()
    cid = course["id"]
    client.post(f"/api/v1/courses/{cid}/enroll", headers=auth("student-token"))
    statuses = [
        client.post(f"/api/v1/courses/{cid}/chat", json={"question": f"q{i}"}, headers=auth("student-token")).status_code
        for i in range(rate_limit.settings.rate_limit_chat_per_minute + 1)
    ]
    assert statuses[-1] == 429


def test_analytics_owner_only(client, make_course):
    course = make_course()
    assert client.get(f"/api/v1/courses/{course['id']}/chat/analytics", headers=auth("lecturer2-token")).status_code == 403
    resp = client.get(f"/api/v1/courses/{course['id']}/chat/analytics", headers=auth("lecturer-token"))
    assert resp.status_code == 200, resp.text
    assert len(resp.json()["daily"]) == 30


# ---------------------------------------------------------------- announcements & admin


def test_announcement_notifies_enrolled_students(client, make_course):
    course = make_course()
    client.post(f"/api/v1/courses/{course['id']}/enroll", headers=auth("student-token"))
    resp = client.post(
        f"/api/v1/courses/{course['id']}/announcements",
        json={"title": "Quiz moved", "body": "Now on Friday"},
        headers=auth("lecturer-token"),
    )
    assert resp.status_code == 201
    feed = client.get("/api/v1/announcements/feed", headers=auth("student-token")).json()
    assert feed[0]["title"] == "Quiz moved" and feed[0]["course_code"] == "CSC 201"
    assert client.get("/api/v1/notifications", headers=auth("student2-token")).json()["unread_count"] == 0
    assert client.get("/api/v1/notifications", headers=auth("student-token")).json()["unread_count"] == 1


def test_admin_role_management(client):
    users = client.get("/api/v1/admin/users", params={"search": "student@"}, headers=auth("admin-token")).json()
    student_id = users["items"][0]["id"]
    assert client.get("/api/v1/admin/users", headers=auth("lecturer-token")).status_code == 403

    resp = client.patch(f"/api/v1/admin/users/{student_id}/role", json={"role": "lecturer"}, headers=auth("admin-token"))
    assert resp.json()["role"] == "lecturer"

    me = client.get("/api/v1/auth/me", headers=auth("admin-token")).json()
    resp = client.patch(f"/api/v1/admin/users/{me['id']}/role", json={"role": "student"}, headers=auth("admin-token"))
    assert resp.status_code == 400

    logs = client.get("/api/v1/admin/audit-logs", headers=auth("admin-token")).json()
    assert logs["items"][0]["action"] == "user.role_change" and logs["total"] >= 1
    filtered = client.get("/api/v1/admin/audit-logs", params={"action": "course."}, headers=auth("admin-token")).json()
    assert filtered["total"] == 0


def test_suspended_user_is_blocked(client):
    users = client.get("/api/v1/admin/users", params={"search": "student2"}, headers=auth("admin-token")).json()
    client.patch(
        f"/api/v1/admin/users/{users['items'][0]['id']}/suspension", json={"is_suspended": True}, headers=auth("admin-token")
    )
    assert client.get("/api/v1/auth/me", headers=auth("student2-token")).status_code == 403


# ---------------------------------------------------------------- quizzes


def test_quiz_hides_answers_until_submitted(client, make_course, db, monkeypatch):
    from app.routers import study as study_router

    course = make_course()
    material_id = _ready_material(db, course["id"])
    client.post(f"/api/v1/courses/{course['id']}/enroll", headers=auth("student-token"))

    async def fake_quiz(db, material, n, difficulty, page_from, page_to):
        return [
            {
                "question": "LIFO?",
                "options": ["Stack", "Queue", "Tree", "Graph"],
                "answer_index": 0,
                "explanation": "Stacks are LIFO",
                "page": 2,
            },
            {
                "question": "FIFO?",
                "options": ["Stack", "Queue", "Tree", "Graph"],
                "answer_index": 1,
                "explanation": "Queues are FIFO",
                "page": 3,
            },
        ]

    monkeypatch.setattr(study_router.study_service, "generate_quiz", fake_quiz)
    quiz = client.post(
        "/api/v1/quizzes", json={"material_id": material_id, "num_questions": 3}, headers=auth("student-token")
    ).json()
    assert "answer_index" not in quiz["questions"][0]
    assert client.get(f"/api/v1/quizzes/{quiz['id']}", headers=auth("student2-token")).status_code == 404

    graded = client.post(f"/api/v1/quizzes/{quiz['id']}/submit", json={"answers": [0, 0]}, headers=auth("student-token")).json()
    assert graded["score"] == 1 and graded["questions"][1]["correct"] is False
    assert graded["questions"][1]["answer_index"] == 1

    progress = client.get("/api/v1/me/progress", headers=auth("student-token")).json()
    assert progress["quizzes_taken"] == 1 and progress["average_score_pct"] == 50.0
    # Study activity: today shows the quiz, and the 50% score puts the material on the revisit list.
    assert len(progress["activity"]) == 84 and progress["activity"][-1]["quizzes"] == 1
    assert progress["current_streak"] == 1 and progress["active_days"] == 1
    assert progress["to_revisit"][0]["material_id"] == material_id
    assert progress["to_revisit"][0]["score_pct"] == 50.0 and progress["to_revisit"][0]["course_code"]
    assert client.get("/api/v1/me/progress", params={"tz_offset": 9999}, headers=auth("student-token")).status_code == 422
    # Another student's progress is empty.
    other = client.get("/api/v1/me/progress", headers=auth("student2-token")).json()
    assert other["active_days"] == 0 and other["to_revisit"] == []


def test_course_overview_answers_questions_about_the_course(client, make_course, fake_ai, db):
    from bson import ObjectId

    course = make_course(description="Stacks, queues and trees")
    cid = course["id"]
    material_id = _ready_material(db, cid, title="Linked structures")
    run(
        db.materials.update_one(
            {"_id": ObjectId(material_id)}, {"$set": {"summary": "Covers linked lists.", "learning_objectives": ["Build a list"]}}
        )
    )
    run(db.material_sections.insert_one({"material_id": ObjectId(material_id), "order": 0, "title": "Singly linked lists"}))
    client.post(f"/api/v1/courses/{cid}/enroll", headers=auth("student-token"))

    fake_ai["no_match_answer"] = "From the course outline, it covers stacks, queues and trees."
    resp = client.post(
        f"/api/v1/courses/{cid}/chat", json={"question": "What does this course teach?"}, headers=auth("student-token")
    ).json()
    assert resp["no_results"] is False
    system = fake_ai["prompts"][-1][0]["content"]
    for expected in (
        "Stacks, queues and trees",
        "Linked structures",
        "Covers linked lists.",
        "Build a list",
        "Singly linked lists",
    ):
        assert expected in system


def test_long_multi_part_questions_are_split_into_queries(client, make_course, fake_ai, db, monkeypatch):
    course = make_course()
    cid = course["id"]
    material_id = _ready_material(db, cid)
    client.post(f"/api/v1/courses/{cid}/enroll", headers=auth("student-token"))

    searched: list[str] = []

    async def embed_one(text):
        searched.append(text)
        return [1.0, 0.0, 0.0]

    monkeypatch.setattr(rag_service, "embed_one", embed_one)
    fake_ai["matches"] = [{"id": "v1", "score": 0.9, "metadata": {"material_id": material_id, "page_number": 2, "text": "RL"}}]
    fake_ai["plan"] = "what is reinforcement learning\nlarge language models as few-shot learners"
    question = (
        "So help me understand what reinforcement learning is. And then they say that large language models are "
        "few-shot learners, what do they mean by that basically?"
    )
    resp = client.post(f"/api/v1/courses/{cid}/chat", json={"question": question}, headers=auth("student-token")).json()
    assert searched == ["what is reinforcement learning", "large language models as few-shot learners"]
    assert len(resp["citations"]) == 1, "the same excerpt found by both queries is listed once"

    searched.clear()
    fake_ai["plans"].clear()
    client.post(f"/api/v1/courses/{cid}/chat", json={"question": "What is a stack?"}, headers=auth("student-token"))
    assert fake_ai["plans"] == [] and searched == ["What is a stack?"], "short first questions are searched as typed"
