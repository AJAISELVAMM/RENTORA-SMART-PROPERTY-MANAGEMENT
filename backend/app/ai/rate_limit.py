"""Small per-process sliding-window limits for costly AI operations."""

from collections import defaultdict, deque
from threading import Lock
from time import monotonic

from fastapi import HTTPException

_calls: dict[tuple[str, str], deque[float]] = defaultdict(deque)
_lock = Lock()


def enforce_ai_limit(user_id: str, operation: str, limit: int, window_seconds: int = 60) -> None:
    now = monotonic()
    key = (user_id, operation)
    with _lock:
        calls = _calls[key]
        while calls and now - calls[0] >= window_seconds:
            calls.popleft()
        if not calls:
            _calls.pop(key, None)
            calls = _calls[key]
        if len(calls) >= limit:
            raise HTTPException(429, "AI operation rate limit exceeded")
        calls.append(now)
