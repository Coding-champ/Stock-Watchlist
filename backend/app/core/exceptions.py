import logging

from fastapi import HTTPException, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

logger = logging.getLogger(__name__)


class ProviderUnavailableError(RuntimeError):
    pass


class ProviderTimeoutError(TimeoutError):
    pass


class ProviderRateLimitError(RuntimeError):
    pass


class UnsupportedAssetCapabilityError(NotImplementedError):
    pass


def request_id(request: Request) -> str:
    return getattr(request.state, 'request_id', '') or request.headers.get('X-Request-ID', '')


async def http_exception_handler(request: Request, exc: HTTPException):
    rid = request_id(request)
    payload = {'detail': exc.detail}
    if rid:
        payload['request_id'] = rid
    return JSONResponse(status_code=exc.status_code, content=payload, headers=exc.headers)


async def validation_exception_handler(request: Request, exc: RequestValidationError):
    rid = request_id(request)
    payload = {'detail': 'Invalid request', 'errors': exc.errors()}
    if rid:
        payload['request_id'] = rid
    return JSONResponse(status_code=422, content=payload)


async def provider_unavailable_handler(request: Request, exc: ProviderUnavailableError):
    rid = request_id(request)
    logger.warning('Market data provider unavailable (request_id=%s): %s', rid, exc)
    return JSONResponse(
        status_code=502,
        content={'detail': 'Market data provider is unavailable', 'request_id': rid},
    )


async def provider_timeout_handler(request: Request, exc: ProviderTimeoutError):
    rid = request_id(request)
    logger.warning('Market data provider timed out (request_id=%s): %s', rid, exc)
    return JSONResponse(
        status_code=504,
        content={'detail': 'Market data provider timed out', 'request_id': rid},
    )


async def provider_rate_limit_handler(request: Request, exc: ProviderRateLimitError):
    rid = request_id(request)
    logger.warning('Market data provider rate limit reached (request_id=%s): %s', rid, exc)
    return JSONResponse(
        status_code=503,
        content={
            'detail': 'Market data provider rate limit reached',
            'request_id': rid,
        },
    )


async def unsupported_capability_handler(request: Request, exc: UnsupportedAssetCapabilityError):
    rid = request_id(request)
    logger.warning('Unsupported market data capability (request_id=%s): %s', rid, exc)
    return JSONResponse(
        status_code=501,
        content={
            'detail': 'Market data capability is not supported',
            'request_id': rid,
        },
    )


async def unexpected_exception_handler(request: Request, exc: Exception):
    rid = request_id(request)
    logger.exception('Unhandled exception (request_id=%s)', rid)
    return JSONResponse(
        status_code=500,
        content={'detail': 'Internal server error', 'request_id': rid},
    )
