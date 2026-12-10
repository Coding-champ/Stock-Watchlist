from fastapi import FastAPI, HTTPException
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse
from slowapi.errors import RateLimitExceeded
from slowapi.middleware import SlowAPIMiddleware

from backend.app.routes import (
    watchlists, stocks, alerts, stock_data, screener, indices, portfolio,
    investment_check, settings as settings_routes, admin, watchlist_expiry,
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

app = FastAPI(
    title="Stock Watchlist API",
    description="API for managing stock watchlists with alerts and detailed stock data",
    version="1.0.0"
)
app.state.limiter = limiter

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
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


# Startup event - start background scheduler
@app.on_event("startup")
async def startup_event():
    """Start background services on application startup"""
    try:
        try:
            from backend.app.database import SessionLocal
            from backend.app.services.portfolio_bootstrap import ensure_default_portfolio
            db = SessionLocal()
            try:
                ensure_default_portfolio(db)
            finally:
                db.close()
        except Exception as exc:
            logger.warning("Could not initialize database-backed services: %s", exc)

        if settings.enable_scheduler:
            from backend.app.services.scheduler import start_scheduler
            # Check alerts every 15 minutes
            start_scheduler(interval_minutes=15)
            logger.info("Background alert scheduler started")
        else:
            logger.info("Background alert scheduler disabled via ENABLE_SCHEDULER=false")
    except Exception as e:
        logger.error(f"Failed to start alert scheduler: {e}")


# Shutdown event - stop background scheduler
@app.on_event("shutdown")
async def shutdown_event():
    """Stop background services on application shutdown"""
    try:
        from backend.app.services.scheduler import stop_scheduler
        stop_scheduler()
        logger.info("Background alert scheduler stopped")
    except Exception as e:
        logger.error(f"Failed to stop alert scheduler: {e}")


# Mount React build directory
frontend_build_path = "frontend/build"
if os.path.exists(frontend_build_path) and os.path.exists(frontend_build_path + "/static"):
    app.mount("/static", StaticFiles(directory=frontend_build_path + "/static"), name="static")


@app.get("/")
def read_root():
    # Serve React app if build exists, otherwise return API info
    if os.path.exists(frontend_build_path + "/index.html"):
        return FileResponse(frontend_build_path + "/index.html")
    return {
        "message": "Stock Watchlist API",
        "docs": "/docs",
        "version": "1.0.0"
    }


@app.get("/health")
def health_check():
    return {"status": "healthy"}


@app.get("/scheduler/status")
def get_scheduler_status():
    """Get the current status of the alert scheduler"""
    try:
        from backend.app.services.scheduler import get_scheduler_status
        return get_scheduler_status()
    except Exception as e:
        return {"error": str(e)}
