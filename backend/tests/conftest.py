import os

# Settings are read at import time; provide inert values so tests never touch real services.
for key, value in {
    "APP_ENV": "test",
    "MONGODB_URI": "mongodb://localhost:27017",
    "CLERK_SECRET_KEY": "sk_test_x",
    "CLERK_PUBLISHABLE_KEY": "pk_test_Y2xlcmsuZXhhbXBsZS5jb20k",
    "CLERK_WEBHOOK_SECRET": "",
    "CLOUDINARY_CLOUD_NAME": "x",
    "CLOUDINARY_API_KEY": "x",
    "CLOUDINARY_API_SECRET": "x",
    "PINECONE_API_KEY": "x",
    "GROQ_API_KEY": "x",
    "ADMIN_EMAILS": "",
}.items():
    os.environ[key] = value

import asyncio  # noqa: E402

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from mongomock_motor import AsyncMongoMockClient  # noqa: E402

from app import dependencies  # noqa: E402
from app.core.rate_limit import limiter  # noqa: E402
from app.main import app  # noqa: E402

USERS = {
    "student-token": {"sub": "clerk_student", "email": "student@uni.edu", "first_name": "Ama", "last_name": "Mensah"},
    "student2-token": {"sub": "clerk_student2", "email": "student2@uni.edu", "first_name": "Kofi", "last_name": "Owusu"},
    "lecturer-token": {"sub": "clerk_lecturer", "email": "lect@uni.edu", "first_name": "Dr", "last_name": "Boateng"},
    "lecturer2-token": {"sub": "clerk_lecturer2", "email": "lect2@uni.edu", "first_name": "Prof", "last_name": "Asante"},
    "admin-token": {"sub": "clerk_admin", "email": "admin@uni.edu", "first_name": "Ad", "last_name": "Min"},
}
ROLES = {"clerk_lecturer": "lecturer", "clerk_lecturer2": "lecturer", "clerk_admin": "admin"}


@pytest.fixture
def db():
    return AsyncMongoMockClient()["test_db"]


@pytest.fixture(autouse=True)
def clerk_roles(monkeypatch):
    """Never call Clerk from tests; record role syncs instead."""
    from app.services import role_service

    pushed: list[tuple[str, str]] = []

    async def fake_push(clerk_id: str, role: str) -> bool:
        pushed.append((clerk_id, role))
        return True

    monkeypatch.setattr(role_service, "push_role_to_clerk", fake_push)
    role_service.reset_sync_state()
    yield pushed
    role_service.reset_sync_state()


@pytest.fixture
def client(db, monkeypatch):
    async def fake_verify(token: str) -> dict:
        if token not in USERS:
            raise ValueError("bad token")
        return USERS[token]

    monkeypatch.setattr(dependencies, "verify_clerk_token", fake_verify)

    async def get_test_db():
        return db

    app.dependency_overrides[dependencies.get_db] = get_test_db
    limiter.reset()
    test_client = TestClient(app, raise_server_exceptions=False)

    # Provision every user once, then assign staff roles directly in the DB.
    for token in USERS:
        test_client.get("/api/v1/auth/me", headers=auth(token))

    async def set_roles():
        for clerk_id, role in ROLES.items():
            await db.users.update_one({"clerk_id": clerk_id}, {"$set": {"role": role}})

    run(set_roles())
    yield test_client
    app.dependency_overrides.clear()


def run(coro):
    """mongomock is synchronous underneath, so a throwaway loop is safe for setup/asserts."""
    loop = asyncio.new_event_loop()
    try:
        return loop.run_until_complete(coro)
    finally:
        loop.close()


def auth(token: str) -> dict:
    return {"Authorization": f"Bearer {token}"}


@pytest.fixture
def make_course(client):
    def _make(token="lecturer-token", code="CSC 201", **overrides):
        body = {
            "code": code,
            "title": "Data Structures",
            "description": "Stacks, queues, trees",
            "department": "Computer Science",
            "level": 200,
            "semester": "First",
            **overrides,
        }
        resp = client.post("/api/v1/courses", json=body, headers=auth(token))
        assert resp.status_code == 201, resp.text
        return resp.json()

    return _make
