from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import Response
from pydantic import BaseModel, Field

from app.config import settings
from app.core.rate_limit import speech_limit
from app.dependencies import get_current_user
from app.services import speech_service

router = APIRouter(prefix="/api/v1/speech", tags=["speech"])


class SynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=20_000)
    voice: str | None = Field(None, max_length=64)


def _ensure_enabled() -> None:
    if not settings.speech_enabled:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail="Voice features are turned off.")


@router.get("/config")
async def speech_config(_: dict = Depends(get_current_user)):
    return {
        "enabled": settings.speech_enabled,
        "default_voice": settings.speech_default_voice,
        "voices": speech_service.VOICES,
        "max_chars": settings.tts_max_chars,
        "max_audio_mb": settings.speech_max_audio_mb,
    }


@router.post("/warmup")
async def warm_up(_: dict = Depends(get_current_user)):
    """The speech host sleeps when idle; the UI calls this ahead of time to hide the cold start."""
    _ensure_enabled()
    return {"ready": await speech_service.warm_up()}


@router.post("/transcribe")
async def transcribe(file: UploadFile = File(...), _: dict = Depends(speech_limit)):
    _ensure_enabled()
    content_type = (file.content_type or "").split(";")[0].strip().lower()
    if content_type and not (content_type.startswith("audio/") or content_type in ("video/webm", "video/mp4")):
        raise HTTPException(status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE, detail="Upload an audio recording.")
    audio = await file.read(settings.speech_max_audio_bytes + 1)
    if len(audio) > settings.speech_max_audio_bytes:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Recordings are limited to {settings.speech_max_audio_mb} MB. Try a shorter question.",
        )
    if len(audio) < 512:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="That recording was empty.")
    text = await speech_service.transcribe(audio, file.filename or "speech.wav", content_type or "audio/wav")
    return {"text": text}


@router.post("/synthesize")
async def synthesize(payload: SynthesizeRequest, _: dict = Depends(speech_limit)):
    _ensure_enabled()
    text = speech_service.tidy_text(payload.text)
    if not text:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_CONTENT, detail="Nothing to read aloud.")
    if len(text) > settings.tts_max_chars:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Read-aloud requests are limited to {settings.tts_max_chars} characters.",
        )
    audio = await speech_service.synthesize(text, speech_service.resolve_voice(payload.voice))
    return Response(content=audio, media_type="audio/wav", headers={"Cache-Control": "private, max-age=3600"})
