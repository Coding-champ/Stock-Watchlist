from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc, asc, func
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta, date
from threading import Lock
import logging
import pandas as pd
from backend.app.services.yfinance_service import get_historical_prices
from backend.app.services.seasonality_service import (
    get_all_seasonalities,
    calculate_monthly_returns,
    calculate_seasonality,
)
from backend.app.services.analyst_service import get_complete_analyst_overview
from backend.app import schemas
from backend.app.models import (
    Stock as StockModel,
    StockInWatchlist as StockInWatchlistModel,
    StockPriceData as StockPriceDataModel,
    StockFundamentalData as StockFundamentalDataModel,
    Watchlist as WatchlistModel,
    ExtendedStockDataCache as ExtendedStockDataCacheModel,
)
from backend.app.database import get_db, SessionLocal
from backend.app.services.yfinance_service import (
    get_stock_info,
    get_current_stock_data,
    get_fast_market_data,
    get_extended_stock_data,
    get_fast_market_data_with_timestamp,
    get_stock_dividends_and_splits,
    get_stock_calendar_and_earnings,
    get_analyst_data,
    get_institutional_holders,
    get_stock_info_by_identifier,
    get_ticker_from_isin,
    calculate_technical_indicators,
)
from backend.app.services.cache_service import StockDataCacheService
from backend.app.services.stock_service import (
    StockService,
    build_extended_stock_data,
    get_watchlist_entry_timestamp,
)
from backend.app.services.historical_price_service import HistoricalPriceService
from backend.app.services.fundamental_data_service import FundamentalDataService
from backend.app.services.technical_indicators_service import (
    calculate_rsi as ta_calculate_rsi,
    calculate_macd as ta_calculate_macd,
)
from backend.app.utils.signal_interpretation import (
    interpret_rsi as ta_interpret_rsi,
    interpret_macd as ta_interpret_macd,
)
from backend.app.services.stock_query_service import StockQueryService
from backend.app.services.comparison_service import ComparisonService
from backend.app.utils.url_utils import normalize_website_url

router = APIRouter(tags=['stocks'])


@router.get('/performance', response_model=schemas.PerformanceListResponse)
def list_stocks_performance(
    period: str = Query('6m', description='Period: e.g. 6m, 1y, 3y'),
    points: int = Query(24, ge=2, le=180, description='Number of sparkline points'),
    sort: str = Query('desc', description='Sort order by performance: asc|desc'),
    page: int = Query(1, ge=1),
    limit: int = Query(24, ge=1, le=200),
    includeSignals: bool = Query(True, description='Include latest RSI/MACD signals'),
    db: Session = Depends(get_db),
):
    from backend.app.services.stock_performance_service import StockPerformanceService

    return StockPerformanceService(db).list_performance(
        period=period,
        points=points,
        sort=sort,
        page=page,
        limit=limit,
        include_signals=includeSignals,
    )


@router.get('/{stock_id}/seasonality')
def get_stock_seasonality(
    stock_id: int,
    years_back: Optional[int] = Query(None, description='Years to look back'),
    include_series: bool = Query(False, description='Include per-year monthly close series'),
    debug: bool = Query(False, description='Return debugging information'),
    db: Session = Depends(get_db),
):
    from backend.app.services.stock_seasonality_service import StockSeasonalityFacade

    try:
        return StockSeasonalityFacade(db).get_seasonality(
            stock_id=stock_id,
            years_back=years_back,
            include_series=include_series,
            debug=debug,
        )
    except LookupError as exc:
        raise HTTPException(status_code=404, detail='Aktie nicht gefunden')


@router.get('/{stock_id}/data-quality', response_model=Dict[str, Any])
def get_stock_data_quality(stock_id: int, db: Session = Depends(get_db)):
    """
    Get data quality report for a stock
    Shows completeness of historical and fundamental data
    """
    stock = db.query(StockModel).filter(StockModel.id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    historical_service = HistoricalPriceService(db)
    fundamental_service = FundamentalDataService(db)

    price_quality = historical_service.get_data_quality_report(stock_id)
    fundamental_summary = fundamental_service.get_data_summary(stock_id)

    return {
        'stock_id': stock_id,
        'ticker_symbol': stock.ticker_symbol,
        'price_data': price_quality,
        'fundamental_data': fundamental_summary,
        'overall_status': 'complete'
        if price_quality.get('has_data') and fundamental_summary.get('has_data')
        else 'incomplete',
    }


from backend.app.routes.stocks_subrouters import analytics_extended

router.include_router(analytics_extended.router)
