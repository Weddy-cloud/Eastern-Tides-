from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.database import get_database

router = APIRouter(tags=["health"])


@router.get("/health")
async def health_check():
    """Liveness: the process is up."""
    return {"status": "ok"}


@router.get("/health/ready")
async def readiness_check():
    """Readiness: dependencies needed to serve traffic are reachable."""
    try:
        await get_database().command("ping")
    except Exception:
        return JSONResponse(status_code=503, content={"status": "unavailable", "database": "down"})
    return {"status": "ok", "database": "up"}
