from datetime import datetime

from pydantic import BaseModel, Field


class UserCreate(BaseModel):
    clerk_id: str
    email: str
    first_name: str = ""
    last_name: str = ""
    role: str = "student"
    avatar_url: str | None = None


class UserUpdate(BaseModel):
    first_name: str | None = None
    last_name: str | None = None
    avatar_url: str | None = None


class UserResponse(BaseModel):
    id: str
    clerk_id: str
    email: str
    first_name: str
    last_name: str
    role: str
    avatar_url: str | None
    enrolled_courses: list[str] = []
    created_at: datetime
    updated_at: datetime
