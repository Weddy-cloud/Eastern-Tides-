from datetime import datetime

from pydantic import BaseModel


class CourseCreate(BaseModel):
    code: str
    title: str
    description: str
    department: str
    level: int
    semester: str


class CourseUpdate(BaseModel):
    code: str | None = None
    title: str | None = None
    description: str | None = None
    department: str | None = None
    level: int | None = None
    semester: str | None = None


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
    created_at: datetime
    updated_at: datetime


class CourseFilters(BaseModel):
    search: str | None = None
    department: str | None = None
    level: int | None = None
    semester: str | None = None
    page: int = 1
    limit: int = 25
