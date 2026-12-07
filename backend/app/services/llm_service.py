import json
import logging
from collections.abc import AsyncIterator

from groq import AsyncGroq

from app.config import settings
from app.core.errors import ExternalServiceError

logger = logging.getLogger(__name__)

_client: AsyncGroq | None = None


def _get_client() -> AsyncGroq:
    global _client
    if _client is None:
        _client = AsyncGroq(api_key=settings.groq_api_key, timeout=settings.llm_timeout_seconds, max_retries=2)
    return _client


async def complete(
    messages: list[dict],
    *,
    model: str | None = None,
    temperature: float | None = None,
    max_tokens: int | None = None,
    json_mode: bool = False,
) -> str:
    kwargs: dict = {
        "model": model or settings.llm_model,
        "messages": messages,
        "temperature": settings.llm_temperature if temperature is None else temperature,
        "max_tokens": max_tokens or settings.llm_max_tokens,
    }
    if json_mode:
        kwargs["response_format"] = {"type": "json_object"}
    try:
        completion = await _get_client().chat.completions.create(**kwargs)
    except Exception as e:
        raise ExternalServiceError("llm", str(e))
    return completion.choices[0].message.content or ""


async def complete_json(messages: list[dict], **kwargs) -> dict:
    raw = await complete(messages, json_mode=True, **kwargs)
    try:
        data = json.loads(raw)
    except json.JSONDecodeError as e:
        logger.warning("LLM returned invalid JSON: %s", raw[:200])
        raise ExternalServiceError("llm", f"invalid JSON: {e}")
    if not isinstance(data, dict):
        raise ExternalServiceError("llm", "expected a JSON object")
    return data


async def stream(
    messages: list[dict],
    *,
    model: str | None = None,
    temperature: float | None = None,
    max_tokens: int | None = None,
) -> AsyncIterator[str]:
    try:
        response = await _get_client().chat.completions.create(
            model=model or settings.llm_model,
            messages=messages,
            temperature=settings.llm_temperature if temperature is None else temperature,
            max_tokens=max_tokens or settings.llm_max_tokens,
            stream=True,
        )
    except Exception as e:
        raise ExternalServiceError("llm", str(e))
    try:
        async for chunk in response:
            if not chunk.choices:
                continue
            delta = chunk.choices[0].delta.content
            if delta:
                yield delta
    except Exception as e:
        raise ExternalServiceError("llm", str(e))
