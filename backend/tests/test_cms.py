"""Admin console (/cms) endpoints."""

import pytest

from tests.conftest import auth, run
from tests.test_api import fake_ai  # noqa: F401  (fixture used below)

ADMIN = auth("admin-token")


def _user_id(client, search: str) -> str:
    return client.get("/api/v1/admin/users", params={"search": search}, headers=ADMIN).json()["items"][0]["id"]


def test_cms_endpoints_are_admin_only(client):
    for path in (
        "/api/v1/admin/stats",
        "/api/v1/admin/courses",
        "/api/v1/admin/materials",
        "/api/v1/admin/drafts",
        "/api/v1/admin/conversations",
        "/api/v1/admin/faqs",
        "/api/v1/admin/announcements",
        "/api/v1/admin/audit-logs",
    ):
        assert client.get(path, headers=auth("lecturer-token")).status_code == 403, path
        assert client.get(path, headers=ADMIN).status_code == 200, path
    resp = client.post("/api/v1/admin/broadcast", json={"title": "Hello all"}, headers=auth("student-token"))
    assert resp.status_code == 403


def test_stats_include_moderation_counts(client):
    stats = client.get("/api/v1/admin/stats", headers=ADMIN).json()
    assert stats["users"] == 5 and stats["admins"] == 1 and stats["lecturers"] == 2
    assert {"drafts_in_review", "needs_review", "unanswered_discussions", "suspended_users"} <= stats.keys()


def test_user_detail_edit_and_enrollment(client, make_course):
    course = make_course()
    student = _user_id(client, "student@")

    resp = client.patch(f"/api/v1/admin/users/{student}", json={"department": "Physics", "level": 300}, headers=ADMIN)
    assert resp.status_code == 200 and resp.json()["department"] == "Physics"

    assert (
        client.post(f"/api/v1/admin/users/{student}/enrollments", json={"course_id": course["id"]}, headers=ADMIN).status_code
        == 201
    )
    dup = client.post(f"/api/v1/admin/users/{student}/enrollments", json={"course_id": course["id"]}, headers=ADMIN)
    assert dup.status_code == 409
    assert client.get(f"/api/v1/courses/{course['id']}", headers=ADMIN).json()["student_count"] == 1

    detail = client.get(f"/api/v1/admin/users/{student}", headers=ADMIN).json()
    assert detail["user"]["email"] == "student@uni.edu"
    assert [c["code"] for c in detail["enrolled"]] == ["CSC 201"]

    lecturer = _user_id(client, "lect@")
    teaching = client.get(f"/api/v1/admin/users/{lecturer}", headers=ADMIN).json()["teaching"]
    assert teaching[0]["is_owner"] is True

    assert client.delete(f"/api/v1/admin/users/{student}/enrollments/{course['id']}", headers=ADMIN).status_code == 204
    assert client.get(f"/api/v1/courses/{course['id']}", headers=ADMIN).json()["student_count"] == 0
    assert client.get("/api/v1/admin/users/000000000000000000000000", headers=ADMIN).status_code == 404


def test_admin_creates_course_for_lecturer_and_transfers_it(client):
    body = {
        "code": "phy 101",
        "title": "Mechanics",
        "department": "Physics",
        "level": 100,
        "semester": "First",
        "owner_email": "lect@uni.edu",
    }
    bad = client.post("/api/v1/admin/courses", json={**body, "owner_email": "student@uni.edu"}, headers=ADMIN)
    assert bad.status_code == 400
    resp = client.post("/api/v1/admin/courses", json=body, headers=ADMIN)
    assert resp.status_code == 201
    course_id = resp.json()["id"]

    listed = client.get("/api/v1/admin/courses", params={"search": "PHY"}, headers=ADMIN).json()
    assert listed["items"][0]["owner_email"] == "lect@uni.edu" and listed["items"][0]["code"] == "PHY 101"
    # The owner was told, and can manage it.
    assert client.get("/api/v1/notifications", headers=auth("lecturer-token")).json()["unread_count"] == 1
    assert client.get(f"/api/v1/courses/{course_id}", headers=auth("lecturer-token")).json()["can_manage"] is True

    resp = client.patch(f"/api/v1/admin/courses/{course_id}/owner", json={"email": "lect2@uni.edu"}, headers=ADMIN)
    assert resp.status_code == 200
    lecturers = client.get(f"/api/v1/courses/{course_id}/lecturers", headers=ADMIN).json()
    owners = {item["email"]: item["is_owner"] for item in lecturers}
    assert owners == {"lect2@uni.edu": True, "lect@uni.edu": False}

    client.patch(f"/api/v1/courses/{course_id}", json={"is_archived": True}, headers=ADMIN)
    archived = client.get("/api/v1/admin/courses", params={"state": "archived"}, headers=ADMIN).json()
    assert archived["total"] == 1


def test_conversations_filter_and_delete(client, make_course, db):
    from datetime import datetime, timezone

    from bson import ObjectId

    course = make_course()
    student = _user_id(client, "student@")
    now = datetime.now(timezone.utc)
    docs = [
        {
            "user_id": ObjectId(student),
            "course_id": ObjectId(course["id"]),
            "question": "What is a heap?",
            "answer": "A tree",
            "no_results": False,
            "needs_review": False,
            "feedback": 1,
            "created_at": now,
        },
        {
            "user_id": ObjectId(student),
            "course_id": ObjectId(course["id"]),
            "question": "Exam date?",
            "answer": "",
            "no_results": True,
            "needs_review": True,
            "feedback": None,
            "created_at": now,
        },
    ]
    run(db.chat_messages.insert_many(docs))

    all_items = client.get("/api/v1/admin/conversations", headers=ADMIN).json()
    assert all_items["total"] == 2 and all_items["items"][0]["user_email"] == "student@uni.edu"
    review = client.get("/api/v1/admin/conversations", params={"filter": "needs_review"}, headers=ADMIN).json()
    assert [m["question"] for m in review["items"]] == ["Exam date?"]

    message_id = review["items"][0]["id"]
    assert client.delete(f"/api/v1/admin/conversations/{message_id}", headers=ADMIN).status_code == 204
    assert client.delete(f"/api/v1/admin/conversations/{message_id}", headers=ADMIN).status_code == 404
    assert client.get("/api/v1/admin/conversations", headers=ADMIN).json()["total"] == 1


def test_broadcast_targets_audience(client, make_course):
    resp = client.post("/api/v1/admin/broadcast", json={"title": "Maintenance tonight", "audience": "students"}, headers=ADMIN)
    assert resp.json()["sent"] == 2
    assert client.get("/api/v1/notifications", headers=auth("student-token")).json()["unread_count"] == 1
    assert client.get("/api/v1/notifications", headers=auth("lecturer-token")).json()["unread_count"] == 0

    course = make_course()
    client.post(f"/api/v1/courses/{course['id']}/enroll", headers=auth("student2-token"))
    resp = client.post(
        "/api/v1/admin/broadcast",
        json={"title": "Room change", "audience": "course", "course_id": course["id"]},
        headers=ADMIN,
    )
    assert resp.json()["sent"] == 1
    no_course = client.post("/api/v1/admin/broadcast", json={"title": "Room change", "audience": "course"}, headers=ADMIN)
    assert no_course.status_code == 400
    external = client.post("/api/v1/admin/broadcast", json={"title": "Click", "link": "https://evil.test"}, headers=ADMIN)
    assert external.status_code == 422


@pytest.mark.usefixtures("fake_ai")
def test_cross_course_faqs_and_announcements(client, make_course):
    course = make_course()
    client.post(
        f"/api/v1/courses/{course['id']}/faqs",
        json={"question": "Late policy?", "answer": "10% a day"},
        headers=auth("lecturer-token"),
    )
    client.post(
        f"/api/v1/courses/{course['id']}/announcements", json={"title": "Welcome", "body": "Hi"}, headers=auth("lecturer-token")
    )
    faqs = client.get("/api/v1/admin/faqs", params={"search": "late"}, headers=ADMIN).json()
    assert faqs["total"] == 1 and faqs["items"][0]["course_code"] == "CSC 201" and "embedding" not in faqs["items"][0]
    news = client.get("/api/v1/admin/announcements", headers=ADMIN).json()
    assert news["items"][0]["title"] == "Welcome"


@pytest.mark.usefixtures("fake_ai")
def test_admin_deletes_of_published_content_are_audited(client, make_course):
    course = make_course()
    faq = client.post(
        f"/api/v1/courses/{course['id']}/faqs",
        json={"question": "Late policy?", "answer": "10% a day"},
        headers=auth("lecturer-token"),
    ).json()
    news = client.post(
        f"/api/v1/courses/{course['id']}/announcements", json={"title": "Welcome", "body": "Hi"}, headers=auth("lecturer-token")
    ).json()
    assert client.delete(f"/api/v1/faqs/{faq['id']}", headers=ADMIN).status_code == 204
    assert client.delete(f"/api/v1/announcements/{news['id']}", headers=ADMIN).status_code == 204
    actions = [log["action"] for log in client.get("/api/v1/admin/audit-logs", headers=ADMIN).json()["items"]]
    assert actions[:2] == ["announcement.delete", "faq.delete"]
