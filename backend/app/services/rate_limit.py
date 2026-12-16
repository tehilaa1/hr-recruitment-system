"""In-memory sliding-window rate limiting for public (unauthenticated) endpoints.

State lives in process memory, like the demo AI counter: it resets on restart
and is per worker process. That's enough to stop spam bursts against the
single-instance deployment; it is not a distributed quota.
"""
from __future__ import annotations

import threading
import time
from collections import deque

from fastapi import HTTPException, Request
from fastapi import status as http_status

from app.config import get_settings

RATE_LIMIT_MESSAGE = "וואו, איזה מרץ! 😅 נשלחו יותר מדי בקשות. נסו שוב בעוד כמה דקות."


class SlidingWindowLimiter:
    def __init__(self, limit: int, window_seconds: float, max_keys: int = 20_000) -> None:
        self.limit = limit
        self.window = window_seconds
        self._max_keys = max_keys
        self._hits: dict[str, deque] = {}
        self._lock = threading.Lock()

    def hit(self, key: str, now: float | None = None) -> bool:
        """Record one request for `key`; False (not recorded) if it's over the limit."""
        now = time.monotonic() if now is None else now
        with self._lock:
            if len(self._hits) >= self._max_keys:
                self._prune(now)
            q = self._hits.setdefault(key, deque())
            while q and q[0] <= now - self.window:
                q.popleft()
            if len(q) >= self.limit:
                return False
            q.append(now)
            return True

    def _prune(self, now: float) -> None:
        for key in [k for k, q in self._hits.items() if not q or q[-1] <= now - self.window]:
            del self._hits[key]
        if len(self._hits) >= self._max_keys:  # flood of distinct keys: start over
            self._hits.clear()

    def reset(self) -> None:
        with self._lock:
            self._hits.clear()


def client_ip(request: Request) -> str:
    """The caller's IP. Behind Render/Vercel the last TRUSTED_PROXY_HOPS entries of
    X-Forwarded-For were added by our own proxies; anything left of them is
    client-controlled and is ignored."""
    hops = get_settings().TRUSTED_PROXY_HOPS
    forwarded = [p.strip() for p in (request.headers.get("x-forwarded-for") or "").split(",") if p.strip()]
    if hops > 0 and forwarded:
        return forwarded[-hops] if len(forwarded) >= hops else forwarded[0]
    return request.client.host if request.client else "unknown"


def enforce(limiter: SlidingWindowLimiter, key: str) -> None:
    if not limiter.hit(key):
        raise HTTPException(http_status.HTTP_429_TOO_MANY_REQUESTS, RATE_LIMIT_MESSAGE)
