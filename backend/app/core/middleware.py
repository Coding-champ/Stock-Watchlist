import uuid

from starlette.middleware.base import BaseHTTPMiddleware
from starlette.requests import Request

from backend.app.core.logging import request_id_context


class RequestIdLoggingMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        request_id = request.headers.get('X-Request-ID') or str(uuid.uuid4())
        token = request_id_context.set(request_id)
        request.state.request_id = request_id
        try:
            response = await call_next(request)
        finally:
            request_id_context.reset(token)
        response.headers['X-Request-ID'] = request_id
        return response


class SecurityHeadersMiddleware(BaseHTTPMiddleware):
    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        response.headers['X-Content-Type-Options'] = 'nosniff'
        response.headers['X-Frame-Options'] = 'DENY'
        response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
        response.headers['Permissions-Policy'] = 'geolocation=(), microphone=(), camera=()'
        # CSP im Report-Only-Modus: erst nach Frontend-/Asset-Verifikation erzwingen
        response.headers['Content-Security-Policy-Report-Only'] = (
            "default-src 'self'; "
            "script-src 'self' 'unsafe-inline' 'unsafe-eval'; "
            "style-src 'self' 'unsafe-inline'; "
            "img-src 'self' data:; "
            "connect-src 'self'; "
            "font-src 'self'; "
            "object-src 'none'; "
            "base-uri 'self';"
        )
        return response


class NoCacheMiddleware(BaseHTTPMiddleware):
    API_PREFIXES = (
        '/stocks',
        '/watchlists',
        '/alerts',
        '/watchlist-expiry',
        '/stock-data',
        '/screener',
        '/indices',
        '/portfolio',
        '/investment-check',
        '/settings',
        '/admin',
    )

    async def dispatch(self, request: Request, call_next):
        response = await call_next(request)
        if request.url.path.startswith(self.API_PREFIXES):
            response.headers['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
            response.headers['Pragma'] = 'no-cache'
            response.headers['Expires'] = '0'
        return response
