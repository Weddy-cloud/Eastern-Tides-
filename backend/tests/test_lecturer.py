"""Lecturer portal, role management (admin, DB edits, CLI, Clerk mirror) and seeding."""

import argparse
import time

from bson import ObjectId

from app import cli
from app.seed import runner
from app.seed.catalog import AWS, CATALOG, DOTNET, find_courses
from app.services import role_service
from app.services.pdf_service import extract_pages
from app.utils.helpers import utcnow

from .conftest import USERS, auth, run


def _user(db, clerk_id):
    return run(db.users.find_one({"clerk_id": clerk_id}))


def _wait_for(predicate, timeout=2.0):
    deadline = time.monotonic() + timeout
    while time.monotonic() < deadline:
        if predicate():
            return True
        time.sleep(0.02)
    return predicate()


# ------------------------------------------------------------------ lecturer overview


def test_overview_requires_staff(client):
    assert client.get("/api/v1/lecturer/overview", headers=auth("student-token")).status_code == 403
    assert client.get("/api/v1/lecturer/overview").status_code == 401


def test_overview_counts_only_my_courses(client, db, make_course):
    mine = make_course()
    make_course(token="lecturer2-token", code="CSC 999")
    cid = ObjectId(mine["id"])
    now = utcnow()
    run(
        db.materials.insert_many(
            [
                {"course_id": cid, "title": "A", "status": "ready", "created_at": now},
                {"course_id": cid, "title": "B", "status": "failed", "index_error": "bad pdf", "updated_at": now},
                {"course_id": cid, "title": "C", "status": "processing", "created_at": now},
            ]
        )
    )
    # Two students asked the same unanswered question; it counts once in the inbox.
    run(
        db.chat_messages.insert_many(
            [
                {
                    "course_id": cid,
                    "question": "What is X?",
                    "question_key": "what is x",
                    "needs_review": True,
                    "no_results": True,
                    "created_at": now,
                },
                {
                    "course_id": cid,
                    "question": "what is x",
                    "question_key": "what is x",
                    "needs_review": True,
                    "no_results": True,
                    "created_at": now,
                },
                {
                    "course_id": cid,
                    "question": "Explain Y",
                    "question_key": "explain y",
                    "needs_review": False,
                    "no_results": False,
                    "created_at": now,
                },
            ]
        )
    )

    resp = client.get("/api/v1/lecturer/overview", headers=auth("lecturer-token"))
    assert resp.status_code == 200, resp.text
    data = resp.json()
    assert [c["code"] for c in data["courses"]] == ["CSC 201"]
    course = data["courses"][0]
    assert course["materials"] == {"ready": 1, "processing": 1, "queued": 0, "failed": 1}
    assert course["open_reviews"] == 1
    assert course["questions_7d"] == 3 and course["unanswered_7d"] == 2
    assert course["is_owner"] is True
    assert data["totals"]["indexing"] == 1
    assert data["failed_materials"][0]["course_code"] == "CSC 201"
    assert data["failed_materials"][0]["error"] == "bad pdf"

    other = client.get("/api/v1/lecturer/overview", headers=auth("lecturer2-token")).json()
    assert [c["code"] for c in other["courses"]] == ["CSC 999"]


def test_co_lecturer_sees_course_in_overview(client, make_course):
    course = make_course()
    resp = client.post(
        f"/api/v1/courses/{course['id']}/lecturers", json={"email": "lect2@uni.edu"}, headers=auth("lecturer-token")
    )
    assert resp.status_code == 201
    data = client.get("/api/v1/lecturer/overview", headers=auth("lecturer2-token")).json()
    assert data["courses"][0]["code"] == "CSC 201"
    assert data["courses"][0]["is_owner"] is False


def test_lecturer_emails_hidden_from_students(client, make_course):
    course = make_course()
    as_student = client.get(f"/api/v1/courses/{course['id']}/lecturers", headers=auth("student-token")).json()
    assert as_student[0]["name"] and as_student[0]["email"] == ""
    as_owner = client.get(f"/api/v1/courses/{course['id']}/lecturers", headers=auth("lecturer-token")).json()
    assert as_owner[0]["email"] == "lect@uni.edu"


# ------------------------------------------------------------------ roles and Clerk mirror


def test_admin_role_change_syncs_to_clerk(client, db, clerk_roles):
    student = _user(db, "clerk_student")
    resp = client.patch(f"/api/v1/admin/users/{student['_id']}/role", json={"role": "lecturer"}, headers=auth("admin-token"))
    assert resp.status_code == 200
    assert ("clerk_student", "lecturer") in clerk_roles
    assert _user(db, "clerk_student")["clerk_role_synced"] == "lecturer"
    note = run(db.notifications.find_one({"user_id": student["_id"], "type": "account"}))
    assert note["link"] == "/lecturer"


def test_manual_db_role_change_takes_effect_and_syncs(client, db, clerk_roles):
    # Simulate an operator editing MongoDB directly.
    run(db.users.update_one({"clerk_id": "clerk_student"}, {"$set": {"role": "lecturer"}}))
    clerk_roles.clear()
    role_service.reset_sync_state()

    me = client.get("/api/v1/auth/me", headers=auth("student-token")).json()
    assert me["role"] == "lecturer"
    # The new role is enforced immediately...
    assert client.get("/api/v1/lecturer/overview", headers=auth("student-token")).status_code == 200
    # ...and mirrored to Clerk in the background.
    assert _wait_for(lambda: ("clerk_student", "lecturer") in clerk_roles)
    assert _wait_for(lambda: _user(db, "clerk_student").get("clerk_role_synced") == "lecturer")


def test_sync_is_throttled_and_skipped_when_in_step(client, db, clerk_roles):
    client.get("/api/v1/auth/me", headers=auth("student-token"))
    assert _wait_for(lambda: _user(db, "clerk_student").get("clerk_role_synced") == "student")
    clerk_roles.clear()
    for _ in range(3):
        client.get("/api/v1/auth/me", headers=auth("student-token"))
    time.sleep(0.05)
    assert clerk_roles == []


def test_stale_clerk_claim_is_corrected(client, db, clerk_roles, monkeypatch):
    run(db.users.update_one({"clerk_id": "clerk_student"}, {"$set": {"clerk_role_synced": "student"}}))
    clerk_roles.clear()
    role_service.reset_sync_state()
    # Someone set the role to admin in the Clerk dashboard; the DB still says student.
    monkeypatch.setitem(USERS, "student-token", {**USERS["student-token"], "role": "admin"})

    me = client.get("/api/v1/auth/me", headers=auth("student-token")).json()
    assert me["role"] == "student"
    assert client.get("/api/v1/admin/stats", headers=auth("student-token")).status_code == 403
    assert _wait_for(lambda: ("clerk_student", "student") in clerk_roles)


def test_last_admin_cannot_be_demoted_by_service(client, db):
    admin = _user(db, "clerk_admin")
    try:
        run(role_service.change_role(db, admin, "student", source="test"))
    except role_service.RoleChangeError as e:
        assert "admin" in str(e)
    else:
        raise AssertionError("expected RoleChangeError")


def test_cli_set_role(client, db, clerk_roles):
    args = argparse.Namespace(email="STUDENT2@uni.edu", role="lecturer")
    assert run(cli.cmd_set_role(db, args)) == 0
    user = _user(db, "clerk_student2")
    assert user["role"] == "lecturer"
    assert ("clerk_student2", "lecturer") in clerk_roles
    log = run(db.audit_logs.find_one({"action": "user.role_change", "target_id": str(user["_id"])}))
    assert log["actor_email"] == "system:cli"
    assert log["details"]["source"] == "cli"

    missing = argparse.Namespace(email="nobody@uni.edu", role="lecturer")
    assert run(cli.cmd_set_role(db, missing)) == 1

    # Users with a blank email can be found by Clerk ID or database ID.
    by_clerk = argparse.Namespace(email="clerk_student", role="lecturer")
    assert run(cli._find_user(db, "user_unknown")) is None
    run(db.users.update_one({"clerk_id": "clerk_student"}, {"$set": {"clerk_id": "user_abc", "email": ""}}))
    by_clerk.email = "user_abc"
    assert run(cli.cmd_set_role(db, by_clerk)) == 0
    student = run(db.users.find_one({"clerk_id": "user_abc"}))
    assert student["role"] == "lecturer"
    assert run(cli._find_user(db, str(student["_id"])))["_id"] == student["_id"]


def test_blank_email_is_backfilled_from_clerk(client, db, monkeypatch):
    from app import dependencies

    run(db.users.update_one({"clerk_id": "clerk_student"}, {"$set": {"email": "", "last_seen_at": None}}))

    async def fake_fetch(clerk_id):
        return {
            "primary_email_address_id": "e1",
            "email_addresses": [{"id": "e1", "email_address": "Ama@Uni.edu"}],
            "first_name": "Ama",
            "last_name": "Mensah",
        }

    monkeypatch.setattr(dependencies, "fetch_clerk_user", fake_fetch)
    me = client.get("/api/v1/auth/me", headers=auth("student-token")).json()
    assert me["email"] == "ama@uni.edu"


# ------------------------------------------------------------------ seeding


def test_catalog_lookup():
    assert find_courses(None) == list(CATALOG)
    assert find_courses(["dnet101"]) == [DOTNET]
    assert find_courses(["AWS 101"]) == [AWS]
    try:
        find_courses(["NOPE 1"])
    except ValueError as e:
        assert "NOPE1" in str(e)
    else:
        raise AssertionError("expected ValueError")


def test_every_seed_material_renders_to_extractable_text():
    for course in CATALOG:
        for material in course.materials:
            pdf = runner.render_material(course, material)
            pages, total = extract_pages(pdf, 400)
            assert total >= 2, material.file
            text = " ".join(p.text for p in pages)
            assert material.title.split(":")[0].split(" ")[0] in text
            assert "�" not in text


def test_seed_is_idempotent(client, db, monkeypatch):
    uploads, ingested = [], []

    async def upload_file(data, public_id, course_id):
        uploads.append(public_id)
        assert data.startswith(b"%PDF")
        return {"secure_url": f"https://files/{public_id}.pdf", "public_id": f"et/{public_id}", "bytes": len(data)}

    async def ingest(material_id, db_, pdf_bytes=None, notify=True):
        ingested.append((material_id, notify))
        await db_.materials.update_one({"_id": ObjectId(material_id)}, {"$set": {"status": "ready", "chunk_count": 5}})

    monkeypatch.setattr(runner, "render_material", lambda course, material: b"%PDF-1.4 seed")
    monkeypatch.setattr(runner.cloudinary_service, "upload_file", upload_file)
    monkeypatch.setattr(runner.ingestion_service, "ingest_material", ingest)
    owner = _user(db, "clerk_lecturer")
    total = sum(len(c.materials) for c in CATALOG)

    report = run(runner.seed_courses(db, owner, list(CATALOG), log=lambda _: None))
    assert sorted(report.courses_created) == ["AWS 101", "DNET 101"]
    assert report.materials_created == total and not report.failed
    assert all(notify is False for _, notify in ingested)
    dotnet = run(db.courses.find_one({"code": "DNET 101"}))
    assert dotnet["lecturer_id"] == owner["_id"]
    assert dotnet["material_count"] == len(DOTNET.materials)
    assert run(db.materials.count_documents({"status": "ready"})) == total

    again = run(runner.seed_courses(db, owner, list(CATALOG), log=lambda _: None))
    assert again.courses_created == [] and again.materials_created == 0
    assert again.materials_skipped == total
    assert len(uploads) == total

    # The seeded course is managed through the normal lecturer endpoints.
    overview = client.get("/api/v1/lecturer/overview", headers=auth("lecturer-token")).json()
    assert {c["code"] for c in overview["courses"]} == {"AWS 101", "DNET 101"}


def test_seed_without_indexing_leaves_materials_queued(client, db, monkeypatch):
    async def upload_file(data, public_id, course_id):
        return {"secure_url": "https://files/x.pdf", "public_id": public_id, "bytes": len(data)}

    async def ingest(*args, **kwargs):
        raise AssertionError("must not index")

    monkeypatch.setattr(runner, "render_material", lambda course, material: b"%PDF-1.4 seed")
    monkeypatch.setattr(runner.cloudinary_service, "upload_file", upload_file)
    monkeypatch.setattr(runner.ingestion_service, "ingest_material", ingest)
    owner = _user(db, "clerk_admin")
    report = run(runner.seed_courses(db, owner, [AWS], index=False, log=lambda _: None))
    assert report.materials_created == len(AWS.materials)
    assert run(db.materials.count_documents({"status": "queued"})) == len(AWS.materials)
