from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator


class ChatRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=2000)
    session_id: str | None = Field(None, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    material_ids: list[str] | None = Field(None, max_length=20)

    @field_validator("question")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("Question cannot be empty")
        return v


class ChatSourceResponse(BaseModel):
    material_id: str
    material_title: str
    file_name: str
    file_url: str
    pages: list[int]


class CitationResponse(BaseModel):
    index: int
    material_id: str
    material_title: str
    file_name: str
    file_url: str
    page: int
    snippet: str
    score: float


class ChatResponse(BaseModel):
    answer: str
    sources: list[ChatSourceResponse]
    citations: list[CitationResponse] = []
    no_results: bool
    verified: bool = False
    message_id: str = ""


class ChatMessageResponse(BaseModel):
    id: str
    question: str
    answer: str
    sources: list[ChatSourceResponse]
    citations: list[CitationResponse] = []
    no_results: bool
    verified: bool = False
    session_id: str | None = None
    created_at: datetime
    feedback: int | None = None
    lecturer_reply: str | None = None


class ChatSessionSummary(BaseModel):
    session_id: str
    title: str
    message_count: int
    last_message_at: datetime


# --- Assignment Helper ---


class AssignmentSearchRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=5000)


class AssignmentSourceResponse(BaseModel):
    material_id: str
    material_title: str
    file_name: str
    file_url: str
    pages: list[int]
    best_page: int | None = None
    relevance_score: float
    snippet: str


class AssignmentSearchResponse(BaseModel):
    query: str
    sources: list[AssignmentSourceResponse]
    no_results: bool


# --- Feedback ---


class FeedbackRequest(BaseModel):
    feedback: Literal[-1, 0, 1]
    comment: str | None = Field(None, max_length=500)


# --- Analytics ---


class TopicStat(BaseModel):
    topic: str
    count: int


class MaterialUsageStat(BaseModel):
    material_id: str
    material_title: str
    citation_count: int


class DailyStat(BaseModel):
    date: str
    questions: int
    unanswered: int


class AnalyticsResponse(BaseModel):
    total_questions: int
    unanswered_count: int
    positive_feedback: int
    negative_feedback: int
    active_students: int = 0
    enrolled_students: int = 0
    open_review_count: int = 0
    faq_hits: int = 0
    top_topics: list[TopicStat]
    material_usage: list[MaterialUsageStat]
    daily: list[DailyStat] = []
