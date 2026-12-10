from fastapi import HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse


class ProviderUnavailableError(RuntimeError):
    pass


class ProviderTimeoutError(TimeoutError):
    pass


class ProviderRateLimitError(RuntimeError):
    pass


class UnsupportedAssetCapabilityError(NotImplementedError):
    pass


def request_id(request: Request) -> str:
    return getattr(request.state, "request_id", "") or request.headers.get("X-Request-ID", "")


async def http_exception_handler(request: Request, exc: HTTPException):
    rid = request_id(request)
    payload = {"detail": exc.detail}
    if rid:
        payload["request_id"] = rid
    return JSONResponse(status_code=exc.status_code, content=payload, headers=exc.headers)


async def validation_exception_handler(request: Request, exc: RequestValidationError):
    rid = request_id(request)
    payload = {"detail": "Invalid request", "errors": exc.errors()}
    if rid:
        payload["request_id"] = rid
    return JSONResponse(status_code=422, content=payload)


async def provider_unavailable_handler(request: Request, exc: ProviderUnavailableError):
    return JSONResponse(
        status_code=502,
        content={"detail": str(exc) or "Market data provider is unavailable", "request_id": request_id(request)},
    )


async def provider_timeout_handler(request: Request, exc: ProviderTimeoutError):
    return JSONResponse(
        status_code=504,
        content={"detail": str(exc) or "Market data provider timed out", "request_id": request_id(request)},
    )


async def provider_rate_limit_handler(request: Request, exc: ProviderRateLimitError):
    return JSONResponse(
        status_code=503,
        content={"detail": str(exc) or "Market data provider rate limit reached", "request_id": request_id(request)},
    )


async def unsupported_capability_handler(request: Request, exc: UnsupportedAssetCapabilityError):
    return JSONResponse(
        status_code=501,
        content={"detail": str(exc) or "Market data capability is not supported", "request_id": request_id(request)},
    )


async def unexpected_exception_handler(request: Request, exc: Exception):
    return JSONResponse(
        status_code=500,
        content={"detail": "Internal server error", "request_id": request_id(request)},
    )
