from slowapi import Limiter
from slowapi.errors import RateLimitExceeded
from slowapi.util import get_remote_address
from starlette.requests import Request
from starlette.responses import JSONResponse

from backend.app.config import settings


limiter = Limiter(
    key_func=get_remote_address,
    default_limits=[settings.rate_limit_default],
    storage_uri="memory://",
)


async def rate_limit_exceeded_handler(request: Request, exc: RateLimitExceeded) -> JSONResponse:
    request_id = getattr(request.state, "request_id", "") or ""
    payload = {"detail": "Too many requests"}
    if request_id:
        payload["request_id"] = request_id
    retry_after = getattr(exc, "retry_after", None)
    if retry_after is None and getattr(exc, "limit", None) is not None:
        inner_limit = getattr(exc.limit, "limit", None)
        if hasattr(inner_limit, "get_expiry"):
            retry_after = inner_limit.get_expiry()
    return JSONResponse(
        status_code=429,
        content=payload,
        headers={"Retry-After": str(retry_after or 60)},
    )
