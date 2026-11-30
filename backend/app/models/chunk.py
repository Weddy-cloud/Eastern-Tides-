from datetime import datetime

from pydantic import BaseModel


class ChunkInDB(BaseModel):
    material_id: str
    course_id: str
    page_number: int
    chunk_index: int
    text: str
    token_count: int
    pinecone_vector_id: str
    created_at: datetime
