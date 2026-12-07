"""Community Q&A and the upload → review → approve flow (all external services stubbed)."""

import pytest
from bson import ObjectId

from app.routers import content as content_router
from tests.conftest import auth, run

PDF = b"%PDF-1.4 fake"


def _ask(client, token="student-token", **extra):
    body = {
        "title": "How does deferred execution work in LINQ?",
        "body": "My query seems to run twice when I call Count() and then ToList(). Why?",
        "tags": ["LINQ", "c#", "linq"],
        **extra,
    }
    resp = client.post("/api/v1/discussions", json=body, headers=auth(token))
    assert resp.status_code == 201, resp.text
    return resp.json()


def test_question_answer_vote_accept_flow(client, db, make_course):
    course = make_course()
    q = _ask(client, course_id=course["id"])
    assert q["tags"] == ["linq", "c#"]
    assert q["course_code"] == "CSC 201" and q["is_mine"] and q["can_accept"]

    # The course lecturer is notified of the new question.
    lecturer = run(db.users.find_one({"clerk_id": "clerk_lecturer"}))
    assert run(db.notifications.count_documents({"user_id": lecturer["_id"], "type": "discussion"})) == 1

    # Can't vote on your own post; others can, and re-voting the same way is idempotent.
    assert client.post(f"/api/v1/discussions/{q['id']}/vote", json={"value": 1}, headers=auth("student-token")).status_code == 403
    for _ in range(2):
        r = client.post(f"/api/v1/discussions/{q['id']}/vote", json={"value": 1}, headers=auth("student2-token"))
        assert r.json() == {"score": 1, "my_vote": 1}

    a = client.post(
        f"/api/v1/discussions/{q['id']}/answers",
        json={"body": "LINQ queries are lazy: each enumeration re-runs the query."},
        headers=auth("lecturer-token"),
    ).json()
    assert a["author"]["role"] == "lecturer"

    # Only the asker (or a moderator) can accept.
    assert client.post(f"/api/v1/answers/{a['id']}/accept", headers=auth("student2-token")).status_code == 403
    detail = client.post(f"/api/v1/answers/{a['id']}/accept", headers=auth("student-token")).json()
    assert detail["has_accepted"] and detail["answers"][0]["is_accepted"] and detail["has_staff_answer"]

    lecturer = run(db.users.find_one({"_id": lecturer["_id"]}))
    asker = run(db.users.find_one({"clerk_id": "clerk_student"}))
    assert lecturer["reputation"] == 15 and asker["reputation"] == 5

    # Views count once per person.
    for _ in range(3):
        client.get(f"/api/v1/discussions/{q['id']}", headers=auth("student2-token"))
    listed = client.get("/api/v1/discussions", params={"course_id": course["id"]}, headers=auth("student-token")).json()
    assert listed["total"] == 1 and listed["items"][0]["view_count"] == 1

    unanswered = client.get("/api/v1/discussions", params={"sort": "unanswered"}, headers=auth("student-token")).json()
    assert unanswered["total"] == 0


def test_anonymous_questions_hide_the_author(client):
    q = _ask(client, anonymous=True)
    other = client.get(f"/api/v1/discussions/{q['id']}", headers=auth("student2-token")).json()
    assert other["author"]["anonymous"] and other["author"]["name"] == "Anonymous student"
    assert not other["is_mine"] and not other["can_edit"]
    # Staff always post under their name.
    staff_q = _ask(client, token="lecturer-token", anonymous=True)
    assert not staff_q["author"]["anonymous"]


def test_closed_questions_reject_answers_and_authors_cannot_delete_answered(client, make_course):
    course = make_course()
    q = _ask(client, course_id=course["id"])
    client.post(
        f"/api/v1/discussions/{q['id']}/answers",
        json={"body": "An answer from a classmate here."},
        headers=auth("student2-token"),
    )
    assert client.delete(f"/api/v1/discussions/{q['id']}", headers=auth("student-token")).status_code == 409

    assert (
        client.post(f"/api/v1/discussions/{q['id']}/close", json={"closed": True}, headers=auth("student2-token")).status_code
        == 403
    )
    closed = client.post(
        f"/api/v1/discussions/{q['id']}/close", json={"closed": True, "reason": "Duplicate"}, headers=auth("lecturer-token")
    ).json()
    assert closed["is_closed"] and closed["close_reason"] == "Duplicate"
    r = client.post(
        f"/api/v1/discussions/{q['id']}/answers", json={"body": "Too late for this answer."}, headers=auth("student2-token")
    )
    assert r.status_code == 409
    # Moderators can delete anything.
    assert client.delete(f"/api/v1/discussions/{q['id']}", headers=auth("lecturer-token")).status_code == 204


@pytest.fixture
def fake_content(monkeypatch):
    calls = {"processed": [], "ingested": [], "deleted": []}

    async def upload_file(data, public_id, course_id):
        return {"secure_url": f"https://files/{public_id}.pdf", "public_id": f"et/{public_id}", "bytes": len(data)}

    async def delete_file(public_id):
        calls["deleted"].append(public_id)

    async def process(draft_id, db, pdf_bytes=None):
        calls["processed"].append(draft_id)
        content = {
            "summary": "Intro to LINQ.",
            "learning_objectives": ["Explain deferred execution"],
            "sections": [
                {
                    "title": "Deferred execution",
                    "summary": "",
                    "content": "Queries run when enumerated.",
                    "page_start": 1,
                    "page_end": 2,
                }
            ],
        }
        await db.material_drafts.update_one(
            {"_id": ObjectId(draft_id)}, {"$set": {"status": "review", "content": content, "page_count": 2}}
        )

    async def ingest(material_id, db, pdf_bytes=None, notify=True):
        calls["ingested"].append(material_id)

    monkeypatch.setattr(content_router, "upload_file", upload_file)
    monkeypatch.setattr(content_router, "delete_file", delete_file)
    monkeypatch.setattr(content_router, "process_draft", process)
    monkeypatch.setattr(content_router, "ingest_material", ingest)
    return calls


def _upload(client, course_id, token="lecturer-token"):
    return client.post(
        f"/api/v1/courses/{course_id}/drafts",
        data={"title": "Week 4: LINQ", "type": "notes", "week": "4"},
        files={"file": ("linq.pdf", PDF, "application/pdf")},
        headers=auth(token),
    )


def test_upload_is_not_published_until_approved(client, db, make_course, fake_content):
    course = make_course()
    assert _upload(client, course["id"], token="student-token").status_code == 403
    draft = _upload(client, course["id"]).json()
    assert draft["status"] == "processing"

    # Nothing visible to students yet.
    assert client.get(f"/api/v1/courses/{course['id']}/materials", headers=auth("student-token")).json() == []
    assert client.get(f"/api/v1/courses/{course['id']}/content", headers=auth("student-token")).json() == []

    reviewed = client.get(f"/api/v1/drafts/{draft['id']}", headers=auth("lecturer-token")).json()
    assert reviewed["status"] == "review" and reviewed["content"]["sections"][0]["title"] == "Deferred execution"

    edited = reviewed["content"]
    edited["sections"].append({"title": "Operators", "content": "Where, Select, OrderBy.", "page_start": 2})
    material = client.post(
        f"/api/v1/drafts/{draft['id']}/approve", json={"title": "LINQ basics", "content": edited}, headers=auth("lecturer-token")
    ).json()
    assert material["id"] == draft["id"] and material["title"] == "LINQ basics"
    assert material["content_source"] == "structured" and material["section_count"] == 2
    assert fake_content["ingested"] == [draft["id"]]
    assert run(db.material_drafts.count_documents({})) == 0

    # Approving twice fails cleanly.
    assert client.post(f"/api/v1/drafts/{draft['id']}/approve", headers=auth("lecturer-token")).status_code == 404

    outline = client.get(f"/api/v1/courses/{course['id']}/content", headers=auth("student-token")).json()
    assert [s["title"] for s in outline[0]["sections"]] == ["Deferred execution", "Operators"]
    lesson = client.get(f"/api/v1/materials/{draft['id']}/content", headers=auth("student-token")).json()
    assert lesson["learning_objectives"] == ["Explain deferred execution"]


def test_discarding_a_draft_deletes_the_file(client, make_course, fake_content):
    course = make_course()
    draft = _upload(client, course["id"]).json()
    assert client.delete(f"/api/v1/drafts/{draft['id']}", headers=auth("lecturer-token")).status_code == 204
    assert fake_content["deleted"] == [f"et/{draft['id']}"]
    assert client.get(f"/api/v1/courses/{course['id']}/drafts", headers=auth("lecturer-token")).json() == []
