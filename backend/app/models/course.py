from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

Semester = Literal["First", "Second", "Summer"]


class CourseBase(BaseModel):
    @field_validator("code", check_fields=False)
    @classmethod
    def _code(cls, v: str | None) -> str | None:
        return v.strip().upper().replace("  ", " ") if v else v


class CourseCreate(CourseBase):
    code: str = Field(..., min_length=2, max_length=20, pattern=r"^[A-Za-z0-9 \-]+$")
    title: str = Field(..., min_length=3, max_length=150)
    description: str = Field("", max_length=2000)
    department: str = Field(..., min_length=2, max_length=100)
    level: int = Field(..., ge=100, le=900)
    semester: Semester


class CourseUpdate(CourseBase):
    code: str | None = Field(None, min_length=2, max_length=20, pattern=r"^[A-Za-z0-9 \-]+$")
    title: str | None = Field(None, min_length=3, max_length=150)
    description: str | None = Field(None, max_length=2000)
    department: str | None = Field(None, min_length=2, max_length=100)
    level: int | None = Field(None, ge=100, le=900)
    semester: Semester | None = None
    is_archived: bool | None = None


class CourseResponse(BaseModel):
    id: str
    code: str
    title: str
    description: str
    department: str
    level: int
    semester: str
    lecturer_id: str
    lecturer_name: str = ""
    student_count: int = 0
    material_count: int = 0
    is_archived: bool = False
    is_enrolled: bool = False
    can_manage: bool = False
    created_at: datetime
    updated_at: datetime


class CourseListResponse(BaseModel):
    items: list[CourseResponse]
    total: int
    page: int
    limit: int
