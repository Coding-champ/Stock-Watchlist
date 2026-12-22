from fastapi import APIRouter

from backend.app.services.cache_service import StockDataCacheService
from backend.app.routes.stocks_subrouters import (
    analytics,
    crud,
    fundamentals_peers,
    market_data,
    watchlist_ops,
)

router = APIRouter(prefix='/stocks', tags=['stocks'])
router.include_router(crud.router)
router.include_router(watchlist_ops.router)
router.include_router(market_data.router)
router.include_router(fundamentals_peers.router)
router.include_router(analytics.router)
