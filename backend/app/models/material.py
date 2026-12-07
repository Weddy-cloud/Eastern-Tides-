from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field

MaterialType = Literal["slides", "past_question", "notes", "other"]
MaterialStatus = Literal["queued", "processing", "ready", "failed"]


class MaterialResponse(BaseModel):
    id: str
    course_id: str
    title: str
    type: str
    week: int | None = None
    description: str = ""
    file_url: str
    file_name: str
    file_size: int
    page_count: int = 0
    chunk_count: int = 0
    uploaded_by: str
    status: MaterialStatus = "queued"
    is_indexed: bool = False
    index_error: str | None = None
    # "structured": indexed from lecturer-approved sections; "pdf": indexed from the PDF's pages.
    content_source: str = "pdf"
    section_count: int = 0
    summary: str = ""
    created_at: datetime
    updated_at: datetime


class MaterialUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    type: MaterialType | None = None
    week: int | None = Field(None, ge=0, le=52)
    description: str | None = Field(None, max_length=1000)


class KeyPoint(BaseModel):
    point: str
    page: int | None = None


class KeyTerm(BaseModel):
    term: str
    definition: str
    page: int | None = None


class MaterialSummaryResponse(BaseModel):
    material_id: str
    overview: str
    key_points: list[KeyPoint]
    key_terms: list[KeyTerm]
    created_at: datetime
