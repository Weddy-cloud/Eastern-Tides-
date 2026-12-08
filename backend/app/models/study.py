from datetime import date, datetime
from typing import Literal

from pydantic import BaseModel, Field, model_validator


class QuizCreate(BaseModel):
    material_id: str
    num_questions: int = Field(5, ge=3, le=15)
    difficulty: Literal["easy", "medium", "hard"] = "medium"
    page_from: int | None = Field(None, ge=1)
    page_to: int | None = Field(None, ge=1)

    @model_validator(mode="after")
    def _range(self):
        if self.page_from and self.page_to and self.page_from > self.page_to:
            raise ValueError("page_from must be before page_to")
        return self


class QuizQuestionPublic(BaseModel):
    question: str
    options: list[str]
    page: int | None = None


class QuizQuestionGraded(QuizQuestionPublic):
    answer_index: int
    explanation: str
    selected_index: int | None = None
    correct: bool


class QuizResponse(BaseModel):
    id: str
    course_id: str
    material_id: str
    material_title: str
    file_url: str = ""
    difficulty: str
    questions: list[QuizQuestionGraded | QuizQuestionPublic]
    submitted: bool
    score: int | None = None
    total: int
    created_at: datetime
    submitted_at: datetime | None = None


class QuizSubmit(BaseModel):
    answers: list[int | None] = Field(..., max_length=15)


class QuizHistoryItem(BaseModel):
    id: str
    course_id: str
    course_code: str = ""
    material_title: str
    score: int | None
    total: int
    submitted: bool
    created_at: datetime


class ActivityDay(BaseModel):
    date: date
    questions: int
    quizzes: int


class RevisitItem(BaseModel):
    """A material whose most recent quiz score was low."""

    material_id: str
    course_id: str
    course_code: str = ""
    material_title: str
    quiz_id: str
    score_pct: float


class StudentProgress(BaseModel):
    quizzes_taken: int
    average_score_pct: float | None
    questions_asked: int
    recent_quizzes: list[QuizHistoryItem]
    activity: list[ActivityDay] = []
    active_days: int = 0
    current_streak: int = 0
    longest_streak: int = 0
    to_revisit: list[RevisitItem] = []
