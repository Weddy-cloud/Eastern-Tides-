"""Client for the external speech microservice (Azure-backed speech-to-text and text-to-speech).

The service exposes `POST /stt` (multipart `file`, returns `{"text": ...}`) and `POST /tts`
(JSON `{text, voice}`, returns `audio/wav`). It sends no CORS headers and has no auth, so the
browser always goes through this API, which adds authentication, rate limits and size caps.
It runs on a host that sleeps when idle; `warm_up` lets the UI wake it before it's needed.
"""

import logging
import re

import httpx

from app.config import settings
from app.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)

# Azure neural voices verified against the service. Unknown voices make it return a 500,
# so requests are checked against this list before they are forwarded.
VOICES: list[dict[str, str]] = [
    {"id": "en-US-JennyNeural", "label": "Jenny", "accent": "American", "gender": "female"},
    {"id": "en-US-GuyNeural", "label": "Guy", "accent": "American", "gender": "male"},
    {"id": "en-US-AvaNeural", "label": "Ava", "accent": "American", "gender": "female"},
    {"id": "en-US-AndrewNeural", "label": "Andrew", "accent": "American", "gender": "male"},
    {"id": "en-GB-SoniaNeural", "label": "Sonia", "accent": "British", "gender": "female"},
    {"id": "en-GB-RyanNeural", "label": "Ryan", "accent": "British", "gender": "male"},
    {"id": "en-NG-EzinneNeural", "label": "Ezinne", "accent": "Nigerian", "gender": "female"},
    {"id": "en-NG-AbeoNeural", "label": "Abeo", "accent": "Nigerian", "gender": "male"},
    {"id": "en-KE-AsiliaNeural", "label": "Asilia", "accent": "Kenyan", "gender": "female"},
    {"id": "en-ZA-LeahNeural", "label": "Leah", "accent": "South African", "gender": "female"},
    {"id": "en-IN-NeerjaNeural", "label": "Neerja", "accent": "Indian", "gender": "female"},
]
VOICE_IDS = frozenset(v["id"] for v in VOICES)

_client: httpx.AsyncClient | None = None


def _get_client() -> httpx.AsyncClient:
    global _client
    if _client is None:
        _client = httpx.AsyncClient(
            base_url=settings.speech_service_url.rstrip("/"),
            timeout=httpx.Timeout(settings.speech_timeout_seconds, connect=15.0),
        )
    return _client


async def close() -> None:
    global _client
    if _client is not None:
        await _client.aclose()
        _client = None


def resolve_voice(voice: str | None) -> str:
    return voice if voice in VOICE_IDS else settings.speech_default_voice


_WS = re.compile(r"\s+")


def tidy_text(text: str) -> str:
    """Collapse whitespace and drop characters the synthesizer would read out or choke on."""
    text = text.replace("<", " ").replace(">", " ").replace("&", " and ")
    return _WS.sub(" ", text).strip()


async def warm_up() -> bool:
    try:
        res = await _get_client().get("/health", timeout=httpx.Timeout(60.0, connect=15.0))
        return res.status_code == 200
    except httpx.HTTPError as e:
        logger.info("Speech service warm-up failed: %s", e)
        return False


async def transcribe(audio: bytes, filename: str, content_type: str) -> str:
    try:
        res = await _get_client().post("/stt", files={"file": (filename, audio, content_type)})
    except httpx.HTTPError as e:
        raise ExternalServiceError("speech", f"stt request failed: {e}")
    if res.status_code != 200:
        raise ExternalServiceError("speech", f"stt returned {res.status_code}: {res.text[:200]}")
    try:
        data = res.json()
    except ValueError:
        raise ExternalServiceError("speech", "stt returned invalid JSON")
    return str(data.get("text") or "").strip()


async def synthesize(text: str, voice: str) -> bytes:
    try:
        res = await _get_client().post("/tts", json={"text": text, "voice": voice})
    except httpx.HTTPError as e:
        raise ExternalServiceError("speech", f"tts request failed: {e}")
    if res.status_code != 200 or not res.headers.get("content-type", "").startswith("audio/"):
        raise ExternalServiceError("speech", f"tts returned {res.status_code}: {res.text[:200]}")
    return res.content
