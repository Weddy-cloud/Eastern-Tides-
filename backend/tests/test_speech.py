import json

import httpx
import pytest

from app.services import speech_service

from .conftest import auth

WAV = b"RIFF" + b"\x00" * 2000


@pytest.fixture
def speech_calls(monkeypatch):
    """Stand in for the speech microservice and record what it was sent."""
    calls: list[tuple[str, httpx.Request]] = []

    def handler(request: httpx.Request) -> httpx.Response:
        calls.append((request.url.path, request))
        if request.url.path == "/stt":
            return httpx.Response(200, json={"text": " What is a linked list? "})
        if request.url.path == "/tts":
            return httpx.Response(200, content=WAV, headers={"content-type": "audio/wav"})
        if request.url.path == "/health":
            return httpx.Response(200, json={"status": "ok"})
        return httpx.Response(404)

    client = httpx.AsyncClient(base_url="http://speech.test", transport=httpx.MockTransport(handler))
    monkeypatch.setattr(speech_service, "_client", client)
    speech_service.reset_stt_state()
    return calls


def _upstream(monkeypatch, status: int, body: dict) -> list[str]:
    paths: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        paths.append(request.url.path)
        return httpx.Response(status, json=body)

    monkeypatch.setattr(
        speech_service, "_client", httpx.AsyncClient(base_url="http://speech.test", transport=httpx.MockTransport(handler))
    )
    speech_service.reset_stt_state()
    return paths


@pytest.fixture
def whisper(monkeypatch):
    calls: list[str] = []

    async def fake(audio: bytes, filename: str) -> str:
        calls.append(filename)
        return "What is a queue?"

    monkeypatch.setattr(speech_service, "_transcribe_fallback", fake)
    return calls


def test_speech_requires_auth(client):
    assert client.get("/api/v1/speech/config").status_code == 401
    assert client.post("/api/v1/speech/synthesize", json={"text": "hi"}).status_code == 401


def test_config_lists_voices(client):
    data = client.get("/api/v1/speech/config", headers=auth("student-token")).json()
    assert data["enabled"] is True
    assert data["default_voice"] in {v["id"] for v in data["voices"]}


def test_transcribe_forwards_audio(client, speech_calls):
    resp = client.post(
        "/api/v1/speech/transcribe",
        files={"file": ("q.wav", WAV, "audio/wav")},
        headers=auth("student-token"),
    )
    assert resp.status_code == 200, resp.text
    assert resp.json() == {"text": "What is a linked list?"}
    assert [path for path, _ in speech_calls] == ["/stt"]


def test_transcribe_rejects_non_audio_and_empty(client, speech_calls):
    bad_type = client.post(
        "/api/v1/speech/transcribe", files={"file": ("x.pdf", WAV, "application/pdf")}, headers=auth("student-token")
    )
    assert bad_type.status_code == 415
    empty = client.post(
        "/api/v1/speech/transcribe", files={"file": ("q.wav", b"RIFF", "audio/wav")}, headers=auth("student-token")
    )
    assert empty.status_code == 422
    assert speech_calls == []


def test_synthesize_returns_wav_and_whitelists_voice(client, speech_calls):
    resp = client.post(
        "/api/v1/speech/synthesize",
        json={"text": "Stacks  are\nLIFO <b>", "voice": "Not-A-Voice"},
        headers=auth("student-token"),
    )
    assert resp.status_code == 200
    assert resp.headers["content-type"] == "audio/wav"
    assert resp.content == WAV
    sent = json.loads(speech_calls[0][1].content)
    assert sent == {"text": "Stacks are LIFO b", "voice": speech_service.settings.speech_default_voice}

    client.post("/api/v1/speech/synthesize", json={"text": "Hi", "voice": "en-GB-RyanNeural"}, headers=auth("student-token"))
    assert json.loads(speech_calls[1][1].content)["voice"] == "en-GB-RyanNeural"


def test_synthesize_enforces_length(client, speech_calls):
    too_long = "a" * (speech_service.settings.tts_max_chars + 1)
    resp = client.post("/api/v1/speech/synthesize", json={"text": too_long}, headers=auth("student-token"))
    assert resp.status_code == 413
    assert speech_calls == []


def test_upstream_failure_is_503(client, monkeypatch):
    def handler(request: httpx.Request) -> httpx.Response:
        return httpx.Response(500, json={"detail": "boom"})

    monkeypatch.setattr(
        speech_service, "_client", httpx.AsyncClient(base_url="http://speech.test", transport=httpx.MockTransport(handler))
    )
    resp = client.post("/api/v1/speech/synthesize", json={"text": "hello"}, headers=auth("student-token"))
    assert resp.status_code == 503
    assert "voice service" in resp.json()["detail"]


def _post_audio(client):
    return client.post("/api/v1/speech/transcribe", files={"file": ("q.wav", WAV, "audio/wav")}, headers=auth("student-token"))


def test_transcribe_falls_back_and_skips_broken_service(client, monkeypatch, whisper):
    paths = _upstream(monkeypatch, 500, {"detail": "Speech Recognition canceled: CancellationReason.EndOfStream."})
    first = _post_audio(client)
    assert first.status_code == 200 and first.json() == {"text": "What is a queue?"}
    second = _post_audio(client)
    assert second.status_code == 200
    assert paths == ["/stt"]  # the failing service isn't retried during the cooldown
    assert len(whisper) == 2


def test_no_speech_is_empty_text_not_an_outage(client, monkeypatch, whisper):
    _upstream(monkeypatch, 400, {"detail": "No speech could be recognized. Reason: NoMatchReason.InitialSilenceTimeout"})
    resp = _post_audio(client)
    assert resp.status_code == 200 and resp.json() == {"text": ""}
    assert whisper == []


def test_transcribe_503_when_fallback_also_fails(client, monkeypatch):
    _upstream(monkeypatch, 500, {"detail": "boom"})

    async def broken(audio: bytes, filename: str) -> str:
        raise speech_service.ExternalServiceError("speech", "groq down")

    monkeypatch.setattr(speech_service, "_transcribe_fallback", broken)
    resp = _post_audio(client)
    assert resp.status_code == 503
