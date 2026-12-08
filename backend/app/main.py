import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.config import settings
from app.core.errors import register_exception_handlers
from app.core.logging import configure_logging
from app.core.middleware import RequestContextMiddleware
from app.database import close_db, connect_db, ensure_indexes, get_database, run_migrations
from app.routers import (
    admin,
    assignments,
    auth,
    chat,
    community,
    content,
    courses,
    discussions,
    health,
    lecturer,
    materials,
    speech,
    study,
)
from app.services import speech_service
from app.services.content_service import resume_pending_drafts
from app.services.ingestion_service import resume_pending_ingestions

configure_logging(settings.log_level, settings.log_json)
logger = logging.getLogger(__name__)

_background: set[asyncio.Task] = set()


@asynccontextmanager
async def lifespan(app: FastAPI):
    await connect_db()
    db = get_database()
    await ensure_indexes(db)
    await run_migrations(db)
    for job in (resume_pending_ingestions(db), resume_pending_drafts(db)):
        task = asyncio.create_task(job)
        _background.add(task)
        task.add_done_callback(_background.discard)
    logger.info("Eastern Tides API started (env=%s)", settings.app_env)
    yield
    for t in _background:
        t.cancel()
    await speech_service.close()
    await close_db()


app = FastAPI(
    title="Eastern Tides API",
    description="Campus Q&A Assistant with RAG-powered AI",
    version="1.0.0",
    lifespan=lifespan,
    docs_url=None if settings.is_production else "/docs",
    redoc_url=None,
    openapi_url=None if settings.is_production else "/openapi.json",
)

register_exception_handlers(app)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "X-Request-ID"],
    expose_headers=["X-Request-ID", "Retry-After"],
    max_age=600,
)
app.add_middleware(RequestContextMiddleware, hsts=settings.is_production)

for r in (health, auth, courses, materials, content, chat, assignments, community, discussions, study, speech, lecturer, admin):
    app.include_router(r.router)
