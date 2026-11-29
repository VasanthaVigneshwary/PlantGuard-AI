"""Small per-process upload limiter; use a shared store for multi-worker hosting."""
from __future__ import annotations

from collections import defaultdict, deque
from threading import Lock
import time


class SlidingWindowRateLimiter:
    def __init__(self, limit: int = 10, window_seconds: int = 60, max_clients: int = 10_000):
        if limit < 1 or window_seconds < 1 or max_clients < 1:
            raise ValueError("Rate-limit settings must be positive")
        self.limit = limit
        self.window_seconds = window_seconds
        self.max_clients = max_clients
        self._events: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, client_key: str, now: float | None = None) -> tuple[bool, int]:
        timestamp = time.monotonic() if now is None else now
        cutoff = timestamp - self.window_seconds
        with self._lock:
            events = self._events[client_key]
            while events and events[0] <= cutoff:
                events.popleft()
            if len(events) >= self.limit:
                return False, max(1, int(events[0] + self.window_seconds - timestamp + 0.999))
            events.append(timestamp)
            if len(self._events) > self.max_clients:
                stale_keys = [key for key, values in self._events.items() if not values or values[-1] <= cutoff]
                for key in stale_keys:
                    self._events.pop(key, None)
                while len(self._events) > self.max_clients:
                    oldest_key = min(self._events, key=lambda key: self._events[key][-1] if self._events[key] else 0)
                    self._events.pop(oldest_key, None)
            return True, 0
