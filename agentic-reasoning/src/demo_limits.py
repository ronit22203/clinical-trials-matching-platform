"""In-process rate limits for the hosted demo.

Unset or non-positive limits disable that window. Local `make reasoning-serve`
does not set the variables, so this stays inactive on a laptop.
"""
from __future__ import annotations

import os
import time
from dataclasses import dataclass


def _positive_int(name: str) -> int:
    raw = os.environ.get(name, "").strip()
    if not raw:
        return 0
    try:
        value = int(raw)
    except ValueError:
        return 0
    return value if value > 0 else 0


@dataclass(frozen=True)
class LimitDecision:
    allowed: bool
    bucket: str
    window: str | None = None
    retry_after_seconds: int | None = None


class WindowLimiter:
    """Count events per identity inside a minute window and a day window."""

    def __init__(self) -> None:
        self._events: dict[str, list[float]] = {}

    def reset(self) -> None:
        self._events.clear()

    def _prune(self, key: str, *, now: float, window_seconds: float) -> list[float]:
        kept = [stamp for stamp in self._events.get(key, []) if now - stamp < window_seconds]
        self._events[key] = kept
        return kept

    def hit(
        self,
        bucket: str,
        identity: str,
        *,
        per_minute: int,
        per_day: int,
        now: float | None = None,
    ) -> LimitDecision:
        if per_minute <= 0 and per_day <= 0:
            return LimitDecision(allowed=True, bucket=bucket)

        moment = time.time() if now is None else now
        minute_key = f"{bucket}:{identity}:minute"
        day_key = f"{bucket}:{identity}:day"

        if per_minute > 0 and len(self._prune(minute_key, now=moment, window_seconds=60)) >= per_minute:
            return LimitDecision(
                allowed=False,
                bucket=bucket,
                window="minute",
                retry_after_seconds=60,
            )
        if per_day > 0 and len(self._prune(day_key, now=moment, window_seconds=86400)) >= per_day:
            return LimitDecision(
                allowed=False,
                bucket=bucket,
                window="day",
                retry_after_seconds=3600,
            )

        if per_minute > 0:
            self._events.setdefault(minute_key, []).append(moment)
        if per_day > 0:
            self._events.setdefault(day_key, []).append(moment)
        return LimitDecision(allowed=True, bucket=bucket)


LIMITER = WindowLimiter()


def enforce(bucket: str, identity: str, *, now: float | None = None) -> LimitDecision:
    """Apply the env-configured limit for one login or query bucket."""
    if bucket == "login":
        per_minute = _positive_int("DEMO_LOGIN_PER_MINUTE")
        per_day = 0
    else:
        per_minute = _positive_int("DEMO_QUERY_PER_MINUTE")
        per_day = _positive_int("DEMO_QUERY_PER_DAY")
    return LIMITER.hit(
        bucket,
        identity,
        per_minute=per_minute,
        per_day=per_day,
        now=now,
    )
