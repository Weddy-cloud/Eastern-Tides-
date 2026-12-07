from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

Role = Literal["student", "lecturer", "admin"]


class UserUpdate(BaseModel):
    first_name: str | None = Field(None, max_length=80)
    last_name: str | None = Field(None, max_length=80)
    student_id: str | None = Field(None, max_length=40)
    department: str | None = Field(None, max_length=100)
    level: int | None = Field(None, ge=100, le=900)


class UserResponse(BaseModel):
    id: str
    clerk_id: str
    email: str
    first_name: str
    last_name: str
    role: Role
    avatar_url: str | None = None
    student_id: str | None = None
    department: str | None = None
    level: int | None = None
    enrolled_courses: list[str] = []
    is_suspended: bool = False
    created_at: datetime
    updated_at: datetime
    last_seen_at: datetime | None = None


class UserListResponse(BaseModel):
    items: list[UserResponse]
    total: int
    page: int
    limit: int


class RoleUpdate(BaseModel):
    role: Role


class SuspensionUpdate(BaseModel):
    is_suspended: bool
