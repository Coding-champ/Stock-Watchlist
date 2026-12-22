from contextlib import asynccontextmanager
from typing import AsyncIterator

from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from backend.app.routes import (
    watchlists,
    stocks,
    alerts,
    stock_data,
    screener,
    indices,
    portfolio,
    investment_check,
    settings as settings_routes,
    admin,
    watchlist_expiry,
)
from backend.app.config import settings
from backend.app.core.logging import configure_logging
from backend.app.core.middleware import (
    NoCacheMiddleware,
    RequestIdLoggingMiddleware,
    SecurityHeadersMiddleware,
)
from backend.app.core.exceptions import (
    ProviderRateLimitError,
    ProviderTimeoutError,
    ProviderUnavailableError,
    UnsupportedAssetCapabilityError,
    http_exception_handler,
    provider_rate_limit_handler,
    provider_timeout_handler,
    provider_unavailable_handler,
    unexpected_exception_handler,
    unsupported_capability_handler,
    validation_exception_handler,
)
from backend.app.core.rate_limit import limiter, rate_limit_exceeded_handler
import os
import logging

configure_logging()
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI) -> AsyncIterator[None]:
    """Initialize app services and manage the explicitly assigned scheduler owner."""
    try:
        from backend.app.database import SessionLocal
        from backend.app.services.portfolio_bootstrap import ensure_default_portfolio

        db = SessionLocal()
        try:
            ensure_default_portfolio(db)
        finally:
            db.close()
    except Exception as exc:
        logger.warning('Could not initialize database-backed services: %s', exc)

    scheduler_started = False
    if settings.enable_scheduler:
        from backend.app.services.scheduler import start_scheduler, stop_scheduler

        try:
            start_scheduler(interval_minutes=15)
            scheduler_started = True
            logger.info('Background alert scheduler started')
        except Exception:
            logger.exception('Failed to start alert scheduler')
            raise
    else:
        logger.info('Background alert scheduler disabled via ENABLE_SCHEDULER=false')

    try:
        yield
    finally:
        if scheduler_started:
            stop_scheduler()
            logger.info('Background alert scheduler stopped')


app = FastAPI(
    title='Stock Watchlist API',
    description='API for managing stock watchlists with alerts and detailed stock data',
    version='1.0.0',
    lifespan=lifespan,
    docs_url='/docs' if settings.docs_enabled else None,
    redoc_url='/redoc' if settings.docs_enabled else None,
    openapi_url='/openapi.json' if settings.docs_enabled else None,
)
app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=False,
    allow_methods=['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allow_headers=['Content-Type', 'Authorization', 'X-Request-ID'],
)
app.add_middleware(NoCacheMiddleware)
app.add_middleware(SecurityHeadersMiddleware)
app.add_middleware(RequestIdLoggingMiddleware)
app.add_middleware(SlowAPIMiddleware)

app.add_exception_handler(HTTPException, http_exception_handler)
app.add_exception_handler(RequestValidationError, validation_exception_handler)
app.add_exception_handler(ProviderUnavailableError, provider_unavailable_handler)
app.add_exception_handler(ProviderTimeoutError, provider_timeout_handler)
app.add_exception_handler(ProviderRateLimitError, provider_rate_limit_handler)
app.add_exception_handler(UnsupportedAssetCapabilityError, unsupported_capability_handler)
app.add_exception_handler(RateLimitExceeded, rate_limit_exceeded_handler)
app.add_exception_handler(Exception, unexpected_exception_handler)

# Include routers
app.include_router(watchlists.router)
app.include_router(stocks.router)
app.include_router(stock_data.router)
app.include_router(alerts.router)
app.include_router(watchlist_expiry.router)
app.include_router(screener.router)
app.include_router(indices.router)
app.include_router(portfolio.router)
app.include_router(investment_check.router)
app.include_router(settings_routes.router)
app.include_router(admin.router)


# Mount React build directory (Vite outputs to assets/, keep static/ fallback if present)
frontend_build_path = 'frontend/build'
if os.path.exists(frontend_build_path):
    assets_path = os.path.join(frontend_build_path, 'assets')
    if os.path.exists(assets_path):
        app.mount('/assets', StaticFiles(directory=assets_path), name='assets')
    static_path = os.path.join(frontend_build_path, 'static')
    if os.path.exists(static_path):
        app.mount('/static', StaticFiles(directory=static_path), name='static')


@app.get('/')
def read_root():
    # Serve React app if build exists, otherwise return API info
    index_path = os.path.join(frontend_build_path, 'index.html')
    if os.path.exists(index_path):
        return FileResponse(index_path)
    return {'message': 'Stock Watchlist API', 'docs': '/docs', 'version': '1.0.0'}


@app.get('/favicon.ico', include_in_schema=False)
def read_favicon():
    favicon_path = os.path.join(frontend_build_path, 'favicon.ico')
    if os.path.exists(favicon_path):
        return FileResponse(favicon_path)
    raise HTTPException(status_code=404, detail='Not found')


@app.get('/health')
def health_check():
    return {'status': 'healthy'}


@app.get('/scheduler/status')
def get_scheduler_status():
    """Get the current status of the alert scheduler"""
    try:
        from backend.app.services.scheduler import get_scheduler_status

        return get_scheduler_status()
    except Exception:
        logger.exception('Error retrieving alert scheduler status')
        raise HTTPException(status_code=500, detail='Scheduler status unavailable')
