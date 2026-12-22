from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc, asc, func
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta, date
from backend.app.config import settings
from backend.app.routes.stocks_subrouters.common import (
    _get_latest_stock_data,
    _normalize_observation_notes,
    _normalize_observation_reasons,
)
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


@router.get('/{stock_id}/analyst-ratings')
def get_stock_analyst_ratings(stock_id: int, db: Session = Depends(get_db)):
    """Return analyst overview/ratings for the given stock."""
    logger = logging.getLogger('analyst_debug')
    try:
        stock = StockQueryService(db).get_stock_id_or_404(stock_id)
        # Delegate to service which may aggregate multiple sources
        overview = get_complete_analyst_overview(stock.ticker_symbol)
        return overview or {'ticker': stock.ticker_symbol, 'analyst_overview': {}}
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f'Error fetching analyst ratings for stock_id={stock_id}: {e}')
        raise HTTPException(status_code=500, detail='Internal error fetching analyst ratings')


@router.get('/', response_model=List[schemas.Stock])
def get_stocks(
    watchlist_id: Optional[int] = Query(None, ge=1, description='Watchlist ID to filter stocks'),
    sort_by: Optional[str] = Query(None, description='Field to sort by'),
    sort_order: Optional[str] = Query('asc', description='Sort order: asc or desc'),
    skip: int = Query(0, ge=0, description='Records to skip'),
    limit: int = Query(
        100, ge=1, le=settings.max_pagination_limit, description='Max records to return'
    ),
    background_tasks: BackgroundTasks = None,
    db: Session = Depends(get_db),
):
    """Get stocks with optional filtering and sorting"""

    if watchlist_id:
        # Use new StockService for watchlist-specific queries
        stock_service = StockService(db)
        stocks_data = stock_service.get_stocks_in_watchlist(watchlist_id)

        # Convert to Stock objects for response
        stocks = []
        watchlist_context_fields = {
            'watchlist_id',
            'position',
            'observation_reasons',
            'observation_notes',
            'exchange',
            'currency',
            'watchlist_added_at',
        }
        for stock_dict in stocks_data:
            stock = StockModel(
                **{k: v for k, v in stock_dict.items() if k not in watchlist_context_fields}
            )
            # Attach watchlist context for API compatibility
            stock.watchlist_id = stock_dict.get('watchlist_id')
            stock.position = stock_dict.get('position')
            stock.observation_reasons = stock_dict.get('observation_reasons', [])
            stock.observation_notes = stock_dict.get('observation_notes')
            stock.exchange = stock_dict.get('exchange')
            stock.currency = stock_dict.get('currency')
            stock.watchlist_added_at = stock_dict.get('watchlist_added_at')

            # Get latest stock data from new price_data table
            latest_data = _get_latest_stock_data(db, stock.id)

            stock.latest_data = latest_data
            stocks.append(stock)

        return stocks[skip : skip + limit]
    else:
        # Get all stocks (no watchlist filter)
        query = db.query(StockModel).filter(StockModel.is_active.is_(True))

        # Apply sorting
        if sort_by:
            order_func = desc if sort_order.lower() == 'desc' else asc
            if hasattr(StockModel, sort_by):
                query = query.order_by(order_func(getattr(StockModel, sort_by)))

        stocks = query.offset(skip).limit(limit).all()

        # Attach latest stock data to each stock
        for s in stocks:
            s.latest_data = _get_latest_stock_data(db, s.id)

        # Batch-fetch cache entries to avoid N+1 queries
        try:
            stock_ids = [s.id for s in stocks]
            cache_map = {}
            if stock_ids:
                cache_entries = (
                    db.query(ExtendedStockDataCacheModel)
                    .filter(ExtendedStockDataCacheModel.stock_id.in_(stock_ids))
                    .all()
                )
                # Map stock_id -> extended_data dict (if present)
                for c in cache_entries:
                    try:
                        if c and getattr(c, 'extended_data', None):
                            cache_map[c.stock_id] = c.extended_data
                    except Exception:
                        continue

            for s in stocks:
                try:
                    ext = cache_map.get(s.id)
                    if ext:
                        ir = (
                            ext.get('irWebsite')
                            or ext.get('ir_website')
                            or ext.get('website')
                            or (ext.get('info_full') or {}).get('website')
                        )
                        ir = normalize_website_url(ir)
                        if ir:
                            setattr(s, 'ir_website', ir)
                except Exception:
                    # don't fail the whole list if one entry is bad
                    continue
        except Exception:
            # best-effort: if batching fails, fall back to per-stock logic (kept minimal)
            try:
                for s in stocks:
                    try:
                        cache_entry = (
                            db.query(ExtendedStockDataCacheModel)
                            .filter(ExtendedStockDataCacheModel.stock_id == s.id)
                            .first()
                        )
                        if cache_entry and cache_entry.extended_data:
                            ext = cache_entry.extended_data
                            ir = (
                                ext.get('irWebsite')
                                or ext.get('ir_website')
                                or ext.get('website')
                                or (ext.get('info_full') or {}).get('website')
                            )
                            ir = normalize_website_url(ir)
                            if ir:
                                setattr(s, 'ir_website', ir)
                    except Exception:
                        continue
            except Exception:
                pass

        return stocks


@router.get('/{stock_id}', response_model=schemas.Stock)
def get_stock(
    stock_id: int,
    watchlist_id: Optional[int] = Query(None, ge=1, description='Watchlist context'),
    background_tasks: BackgroundTasks = None,
    db: Session = Depends(get_db),
):
    """Get a specific stock with its latest data"""
    stock = StockQueryService(db).get_stock_id_or_404(stock_id)

    # If watchlist_id provided, get watchlist context
    if watchlist_id:
        watchlist_entry = (
            db.query(StockInWatchlistModel)
            .filter(
                StockInWatchlistModel.watchlist_id == watchlist_id,
                StockInWatchlistModel.stock_id == stock_id,
            )
            .first()
        )

        if watchlist_entry:
            stock.watchlist_id = watchlist_entry.watchlist_id
            stock.position = watchlist_entry.position
            stock.observation_reasons = watchlist_entry.observation_reasons
            stock.observation_notes = watchlist_entry.observation_notes
            stock.exchange = watchlist_entry.exchange
            stock.currency = watchlist_entry.currency
            stock.watchlist_added_at = get_watchlist_entry_timestamp(watchlist_entry)

    # Get latest stock data from new price_data table
    latest_data = _get_latest_stock_data(db, stock_id)

    stock.latest_data = latest_data
    # Try to attach investor-relations / website link from extended cache if present
    try:
        cache_entry = (
            db.query(ExtendedStockDataCacheModel)
            .filter(ExtendedStockDataCacheModel.stock_id == stock_id)
            .first()
        )
        if cache_entry and cache_entry.extended_data:
            ext = cache_entry.extended_data
            ir_website = (
                ext.get('irWebsite')
                or ext.get('ir_website')
                or ext.get('website')
                or (ext.get('info_full') or {}).get('website')
            )
            ir_website = normalize_website_url(ir_website)
            if ir_website:
                setattr(stock, 'ir_website', ir_website)
    except Exception:
        pass

    return stock


@router.get('/search-db/', response_model=List[schemas.Stock])
def search_stocks_in_database(
    q: str = Query(..., min_length=1, description='Search query (Name, Ticker, ISIN, WKN)'),
    limit: int = Query(
        20,
        ge=1,
        le=settings.max_search_results,
        description='Maximum number of results',
    ),
    db: Session = Depends(get_db),
):
    """
    Search for stocks in the local database by name, ticker symbol, ISIN, or WKN.
    Returns a list of matching stocks with their latest data.

    Search is case-insensitive and supports partial matches.
    """
    search_term = f'%{q}%'

    # Search across multiple fields using OR conditions
    query = (
        db.query(StockModel)
        .filter(
            StockModel.is_active.is_(True),
            (StockModel.name.ilike(search_term))
            | (StockModel.ticker_symbol.ilike(search_term))
            | (StockModel.isin.ilike(search_term))
            | (StockModel.wkn.ilike(search_term)),
        )
        .limit(limit)
    )

    stocks = query.all()

    # Enrich stocks with latest data
    for stock in stocks:
        stock.latest_data = _get_latest_stock_data(db, stock.id)

        # Get the first watchlist this stock belongs to (if any)
        watchlist_entry = (
            db.query(StockInWatchlistModel)
            .filter(StockInWatchlistModel.stock_id == stock.id)
            .first()
        )

        if watchlist_entry:
            stock.watchlist_id = watchlist_entry.watchlist_id
            stock.position = watchlist_entry.position
            stock.observation_reasons = watchlist_entry.observation_reasons or []
            stock.observation_notes = watchlist_entry.observation_notes
            stock.exchange = watchlist_entry.exchange
            stock.currency = watchlist_entry.currency
            stock.expiry_enabled = watchlist_entry.expiry_enabled
            stock.expiry_date = watchlist_entry.expiry_date

    return stocks
