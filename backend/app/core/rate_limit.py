import asyncio
import time
from collections import defaultdict, deque

from fastapi import Depends, HTTPException, status

from app.config import settings
from app.dependencies import get_current_user


class SlidingWindowLimiter:
    """In-process sliding-window rate limiter.

    Limits are per process: behind multiple workers the effective limit is multiplied
    by the worker count. Swap for a Redis-backed limiter when scaling horizontally.
    """

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = asyncio.Lock()

    async def hit(self, key: str, limit: int, window_seconds: int) -> int:
        """Record a hit. Returns 0 if allowed, else seconds until the next slot frees up."""
        now = time.monotonic()
        async with self._lock:
            hits = self._hits[key]
            while hits and hits[0] <= now - window_seconds:
                hits.popleft()
            if len(hits) >= limit:
                return max(1, int(hits[0] + window_seconds - now) + 1)
            hits.append(now)
            if len(self._hits) > 50_000:
                self._evict(now, window_seconds)
            return 0

    def _evict(self, now: float, window_seconds: int) -> None:
        stale = [k for k, v in self._hits.items() if not v or v[-1] <= now - window_seconds]
        for k in stale:
            del self._hits[k]

    def reset(self) -> None:
        self._hits.clear()


limiter = SlidingWindowLimiter()


def rate_limit(bucket: str, limit: int, window_seconds: int = 60):
    async def _dep(user: dict = Depends(get_current_user)) -> dict:
        retry_after = await limiter.hit(f"{bucket}:{user['_id']}", limit, window_seconds)
        if retry_after:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail=f"You're going a bit fast. Try again in {retry_after}s.",
                headers={"Retry-After": str(retry_after)},
            )
        return user

    return _dep


chat_limit = rate_limit("chat", settings.rate_limit_chat_per_minute)
study_limit = rate_limit("study", settings.rate_limit_study_per_minute)
upload_limit = rate_limit("upload", settings.rate_limit_upload_per_hour, 3600)
community_limit = rate_limit("community", settings.rate_limit_community_per_hour, 3600)
speech_limit = rate_limit("speech", settings.rate_limit_speech_per_minute)
