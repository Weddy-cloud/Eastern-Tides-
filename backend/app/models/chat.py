from datetime import datetime

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    question: str


class ChatSourceResponse(BaseModel):
    material_id: str
    material_title: str
    file_name: str
    file_url: str
    pages: list[int]


class ChatResponse(BaseModel):
    answer: str
    sources: list[ChatSourceResponse]
    no_results: bool
    message_id: str = ""


class ChatMessageResponse(BaseModel):
    id: str
    question: str
    answer: str
    sources: list[ChatSourceResponse]
    no_results: bool
    created_at: datetime
    feedback: int | None = None


# --- Assignment Helper models ---

class AssignmentSearchRequest(BaseModel):
    question: str = Field(..., min_length=1, max_length=5000)


class AssignmentSourceResponse(BaseModel):
    material_id: str
    material_title: str
    file_name: str
    file_url: str
    pages: list[int]
    relevance_score: float
    snippet: str


class AssignmentSearchResponse(BaseModel):
    query: str
    sources: list[AssignmentSourceResponse]
    no_results: bool


# --- Feedback models ---

class FeedbackRequest(BaseModel):
    feedback: int = Field(..., ge=-1, le=1)


# --- Analytics models ---

class TopicStat(BaseModel):
    topic: str
    count: int


class MaterialUsageStat(BaseModel):
    material_id: str
    material_title: str
    citation_count: int


class AnalyticsResponse(BaseModel):
    total_questions: int
    unanswered_count: int
    positive_feedback: int
    negative_feedback: int
    top_topics: list[TopicStat]
    material_usage: list[MaterialUsageStat]
