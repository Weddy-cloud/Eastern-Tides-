from datetime import datetime

from pydantic import BaseModel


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


class ChatMessageResponse(BaseModel):
    id: str
    question: str
    answer: str
    sources: list[ChatSourceResponse]
    no_results: bool
    created_at: datetime
