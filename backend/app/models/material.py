from datetime import datetime

from pydantic import BaseModel


class MaterialResponse(BaseModel):
    id: str
    course_id: str
    title: str
    type: str
    file_url: str
    file_name: str
    file_size: int
    page_count: int = 0
    uploaded_by: str
    is_indexed: bool = False
    index_error: str | None = None
    created_at: datetime
    updated_at: datetime
