import time
from collections import defaultdict, deque
from threading import Lock

from fastapi import HTTPException, Request, status

from app.core.config import settings


class InMemoryRateLimiter:
    def __init__(self):
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = Lock()

    def check(self, key: str, limit: int, window_seconds: int) -> None:
        now = time.monotonic()
        cutoff = now - window_seconds
        with self._lock:
            q = self._hits[key]
            while q and q[0] < cutoff:
                q.popleft()
            if len(q) >= limit:
                retry_after = max(1, int(window_seconds - (now - q[0])))
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="Too many requests. Please try again later.",
                    headers={"Retry-After": str(retry_after)},
                )
            q.append(now)
            # Opportunistic cleanup when dict grows large.
            if len(self._hits) > 10000:
                stale = [k for k, v in self._hits.items() if not v or v[-1] < cutoff]
                for k in stale[:5000]:
                    self._hits.pop(k, None)


rate_limiter = InMemoryRateLimiter()


def _client_ip(request: Request) -> str:
    # Trust X-Forwarded-For first hop only as a best-effort identifier.
    # In production behind a known proxy this is acceptable for basic throttling.
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip() or "unknown"
    xri = request.headers.get("x-real-ip")
    if xri:
        return xri.strip()
    return request.client.host if request.client else "unknown"


def _limit_for_bucket(bucket: str) -> int:
    return {
        "auth": settings.rate_limit_auth_per_window,
        "report_create": settings.rate_limit_report_create_per_window,
        "media_upload": settings.rate_limit_media_upload_per_window,
        "interaction": settings.rate_limit_interaction_per_window,
        "admin": settings.rate_limit_admin_per_window,
    }.get(bucket, settings.rate_limit_default_per_window)


def rate_limit(bucket: str, limit: int | None = None):
    async def _dep(request: Request):
        if not settings.rate_limit_enabled:
            return
        # Don't rate limit CORS preflight.
        if request.method == "OPTIONS":
            return
        lim = limit if limit is not None else _limit_for_bucket(bucket)
        key = f"{bucket}:{_client_ip(request)}"
        rate_limiter.check(key, lim, settings.rate_limit_window_seconds)

    return _dep
