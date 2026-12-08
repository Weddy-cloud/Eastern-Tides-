"""Study activity: per-day counts and streaks, bucketed in the student's local time zone."""

from collections import Counter
from collections.abc import Iterable
from datetime import date, datetime, timedelta

from app.utils.helpers import as_utc

ACTIVITY_DAYS = 84  # 12 weeks: what the dashboard calendar shows.
REVISIT_THRESHOLD = 0.7  # Latest quiz score below this puts a material on the revisit list.


def local_day(dt: datetime, tz_offset_minutes: int) -> date:
    """The calendar day `dt` falls on for a user `tz_offset_minutes` ahead of UTC."""
    return (as_utc(dt) + timedelta(minutes=tz_offset_minutes)).date()


def daily_counts(timestamps: Iterable[datetime], tz_offset_minutes: int) -> Counter[date]:
    return Counter(local_day(ts, tz_offset_minutes) for ts in timestamps if ts)


def streaks(active: set[date], today: date) -> tuple[int, int]:
    """Return (current, longest) runs of consecutive active days.

    The current streak is still alive if the student hasn't studied yet today but did yesterday.
    """
    longest = run = 0
    previous: date | None = None
    for day in sorted(active):
        run = run + 1 if previous and day - previous == timedelta(days=1) else 1
        longest = max(longest, run)
        previous = day

    current = 0
    cursor = today if today in active else today - timedelta(days=1)
    while cursor in active:
        current += 1
        cursor -= timedelta(days=1)
    return current, longest


def build_activity(questions: Counter[date], quizzes: Counter[date], today: date, days: int = ACTIVITY_DAYS) -> list[dict]:
    """One entry per day, oldest first, ending today (days with no activity included)."""
    start = today - timedelta(days=days - 1)
    return [
        {"date": d, "questions": questions.get(d, 0), "quizzes": quizzes.get(d, 0)}
        for d in (start + timedelta(days=i) for i in range(days))
    ]
