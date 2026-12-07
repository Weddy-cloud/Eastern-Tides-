"""Structured course content: upload drafts the lecturer reviews, and the approved sections."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator

from app.models.material import MaterialType

DraftStatus = Literal["processing", "review", "failed", "approving"]


class KeyTermItem(BaseModel):
    term: str = Field(..., min_length=1, max_length=120)
    definition: str = Field(..., min_length=1, max_length=800)


class ContentSection(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    summary: str = Field("", max_length=1500)
    content: str = Field(..., min_length=1, max_length=40_000)
    key_points: list[str] = Field(default_factory=list, max_length=12)
    key_terms: list[KeyTermItem] = Field(default_factory=list, max_length=20)
    page_start: int | None = Field(None, ge=1)
    page_end: int | None = Field(None, ge=1)

    @model_validator(mode="after")
    def _pages_in_order(self):
        if self.page_start and self.page_end and self.page_end < self.page_start:
            self.page_end = self.page_start
        self.key_points = [p.strip()[:500] for p in self.key_points if p and p.strip()]
        return self


class StructuredContent(BaseModel):
    summary: str = Field("", max_length=3000)
    learning_objectives: list[str] = Field(default_factory=list, max_length=12)
    sections: list[ContentSection] = Field(..., min_length=1, max_length=300)


class DraftUpdate(BaseModel):
    title: str | None = Field(None, min_length=1, max_length=200)
    type: MaterialType | None = None
    week: int | None = Field(None, ge=0, le=52)
    description: str | None = Field(None, max_length=1000)
    content: StructuredContent | None = None


class DraftProgress(BaseModel):
    done: int = 0
    total: int = 0


class DraftSummary(BaseModel):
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
    status: DraftStatus
    error: str | None = None
    progress: DraftProgress = DraftProgress()
    warnings: list[str] = []
    section_count: int = 0
    uploaded_by_name: str = ""
    created_at: datetime
    updated_at: datetime


class DraftResponse(DraftSummary):
    content: StructuredContent | None = None


class SectionResponse(ContentSection):
    id: str
    order: int


class MaterialContentResponse(BaseModel):
    material_id: str
    course_id: str
    title: str
    type: str
    week: int | None = None
    file_url: str
    status: str
    summary: str = ""
    learning_objectives: list[str] = []
    sections: list[SectionResponse]
    approved_by_name: str = ""
    approved_at: datetime | None = None


class OutlineSection(BaseModel):
    id: str
    order: int
    title: str
    summary: str = ""
    page_start: int | None = None


class OutlineMaterial(BaseModel):
    material_id: str
    title: str
    type: str
    week: int | None = None
    summary: str = ""
    sections: list[OutlineSection]
