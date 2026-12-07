"""Community Q&A: questions, answers and votes (Stack Overflow style)."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field, field_validator

from app.utils.helpers import normalize_tags

DiscussionSort = Literal["active", "newest", "votes", "unanswered"]


class _TagsMixin(BaseModel):
    @field_validator("tags", mode="before", check_fields=False)
    @classmethod
    def _clean_tags(cls, v):
        return normalize_tags(v) if v is not None else v


class QuestionCreate(_TagsMixin):
    title: str = Field(..., min_length=10, max_length=180)
    body: str = Field(..., min_length=20, max_length=20_000)
    tags: list[str] = Field(default_factory=list, max_length=5)
    course_id: str | None = None
    anonymous: bool = False


class QuestionUpdate(_TagsMixin):
    title: str | None = Field(None, min_length=10, max_length=180)
    body: str | None = Field(None, min_length=20, max_length=20_000)
    tags: list[str] | None = Field(None, max_length=5)


class AnswerCreate(BaseModel):
    body: str = Field(..., min_length=15, max_length=20_000)


class AnswerUpdate(BaseModel):
    body: str = Field(..., min_length=15, max_length=20_000)


class VoteRequest(BaseModel):
    # 0 removes the vote.
    value: Literal[-1, 0, 1]


class CloseRequest(BaseModel):
    closed: bool
    reason: str = Field("", max_length=300)


class Author(BaseModel):
    name: str
    role: str = "student"
    reputation: int = 0
    anonymous: bool = False


class QuestionSummary(BaseModel):
    id: str
    title: str
    excerpt: str
    tags: list[str]
    course_id: str | None = None
    course_code: str = ""
    author: Author
    score: int
    answer_count: int
    view_count: int
    has_accepted: bool
    has_staff_answer: bool = False
    is_closed: bool
    is_mine: bool
    last_activity_at: datetime
    created_at: datetime


class AnswerResponse(BaseModel):
    id: str
    question_id: str
    body: str
    author: Author
    score: int
    my_vote: int = 0
    is_accepted: bool
    is_mine: bool
    can_edit: bool
    created_at: datetime
    edited_at: datetime | None = None


class QuestionDetail(QuestionSummary):
    body: str
    my_vote: int = 0
    can_edit: bool
    can_accept: bool
    can_moderate: bool
    close_reason: str = ""
    edited_at: datetime | None = None
    answers: list[AnswerResponse]


class QuestionListResponse(BaseModel):
    items: list[QuestionSummary]
    total: int
    page: int
    limit: int


class VoteResponse(BaseModel):
    score: int
    my_vote: int


class TagCount(BaseModel):
    tag: str
    count: int


class DiscussionStats(BaseModel):
    total: int
    unanswered: int
    mine: int
