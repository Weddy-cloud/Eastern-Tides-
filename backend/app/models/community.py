"""Announcements, FAQs, the lecturer review inbox and notifications."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


class AnnouncementCreate(BaseModel):
    title: str = Field(..., min_length=3, max_length=150)
    body: str = Field(..., min_length=1, max_length=5000)
    pinned: bool = False


class AnnouncementUpdate(BaseModel):
    title: str | None = Field(None, min_length=3, max_length=150)
    body: str | None = Field(None, min_length=1, max_length=5000)
    pinned: bool | None = None


class AnnouncementResponse(BaseModel):
    id: str
    course_id: str
    course_code: str = ""
    title: str
    body: str
    pinned: bool
    author_id: str
    author_name: str = ""
    created_at: datetime
    updated_at: datetime


class FaqCreate(BaseModel):
    question: str = Field(..., min_length=5, max_length=500)
    answer: str = Field(..., min_length=1, max_length=5000)


class FaqUpdate(BaseModel):
    question: str | None = Field(None, min_length=5, max_length=500)
    answer: str | None = Field(None, min_length=1, max_length=5000)


class FaqResponse(BaseModel):
    id: str
    course_id: str
    question: str
    answer: str
    author_name: str = ""
    hit_count: int = 0
    created_at: datetime
    updated_at: datetime


class ReviewItem(BaseModel):
    """A cluster of identical student questions the bot couldn't answer well."""

    key: str
    question: str
    count: int
    reason: Literal["unanswered", "downvoted"]
    last_asked_at: datetime
    message_ids: list[str]
    sample_answer: str = ""
    feedback_comments: list[str] = []


class ReviewResolve(BaseModel):
    message_ids: list[str] = Field(..., min_length=1, max_length=200)
    answer: str | None = Field(None, max_length=5000)
    publish_to_faq: bool = True
    question: str | None = Field(None, max_length=500)


class NotificationResponse(BaseModel):
    id: str
    type: str
    title: str
    body: str = ""
    link: str = ""
    read: bool
    created_at: datetime


class NotificationListResponse(BaseModel):
    items: list[NotificationResponse]
    unread_count: int
