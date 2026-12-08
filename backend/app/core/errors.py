import logging

from fastapi import FastAPI, HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from app.core.logging import request_id_ctx

logger = logging.getLogger(__name__)


class ExternalServiceError(Exception):
    """Raised when a third-party dependency (LLM, vector DB, storage) fails."""

    def __init__(self, service: str, message: str = ""):
        self.service = service
        super().__init__(message or f"{service} is unavailable")


def _body(detail, code: str) -> dict:
    return {"detail": detail, "code": code, "request_id": request_id_ctx.get()}


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(HTTPException)
    async def _http(_: Request, exc: HTTPException):
        return JSONResponse(
            status_code=exc.status_code,
            content=_body(exc.detail, f"http_{exc.status_code}"),
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation(_: Request, exc: RequestValidationError):
        errors = [{"field": ".".join(str(p) for p in e.get("loc", [])[1:]), "message": e.get("msg", "")} for e in exc.errors()]
        first = errors[0] if errors else {"field": "", "message": "Invalid request"}
        message = f"{first['field']}: {first['message']}" if first["field"] else first["message"]
        content = _body(message, "validation_error")
        content["errors"] = errors
        return JSONResponse(status_code=422, content=content)

    @app.exception_handler(ExternalServiceError)
    async def _external(_: Request, exc: ExternalServiceError):
        logger.error("External service failure: %s: %s", exc.service, exc)
        return JSONResponse(
            status_code=503,
            content=_body(
                "The voice service is temporarily unavailable. Please try again in a moment."
                if exc.service == "speech"
                else "The AI service is temporarily unavailable. Please try again in a moment.",
                "service_unavailable",
            ),
        )

    @app.exception_handler(Exception)
    async def _unhandled(_: Request, exc: Exception):
        logger.exception("Unhandled error")
        return JSONResponse(
            status_code=500,
            content=_body("Something went wrong on our side. Please try again.", "internal_error"),
        )
