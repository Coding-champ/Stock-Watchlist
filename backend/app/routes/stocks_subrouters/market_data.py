from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc, asc, func
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta, date
from fastapi import Request
from backend.app.config import settings, validate_refresh_period
from backend.app.core.rate_limit import limiter
from backend.app.routes.stocks_subrouters.common import logger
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
from backend.app.services.yfinance.stock_info import (
    get_fast_market_data as _get_fast_market_data,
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
from concurrent.futures import ThreadPoolExecutor

router = APIRouter(tags=['stocks'])

EARNINGS_BATCH_MAX_WORKERS = 8


def _fetch_earnings_item(stock_id: int, ticker_symbol: str, name: str) -> schemas.EarningsBatchItem:
    try:
        calendar = get_stock_calendar_and_earnings(ticker_symbol)
    except Exception:
        logger.exception('Error fetching earnings batch item for stock_id=%s', stock_id)
        calendar = None

    if not calendar:
        return schemas.EarningsBatchItem(
            stock_id=stock_id,
            ticker_symbol=ticker_symbol,
            name=name,
            status='error',
            message='Could not fetch calendar/earnings data',
        )

    timezone = None
    try:
        fast = _get_fast_market_data(ticker_symbol)
        if fast:
            timezone = fast.get('timezone')
    except Exception:
        logger.exception('Error fetching timezone for earnings batch stock_id=%s', stock_id)

    return schemas.EarningsBatchItem(
        stock_id=stock_id,
        ticker_symbol=ticker_symbol,
        name=name,
        status='ok',
        calendar=calendar,
        timezone=timezone,
    )


@router.get('/search/{query}')
@limiter.limit(settings.rate_limit_market_data)
def search_stocks(request: Request, query: str) -> Dict[str, Any]:
    """
    Suche nach Aktien anhand eines Ticker-Symbols oder Namens
    """
    stock_info = get_stock_info(query.upper())
    if stock_info:
        return {
            'found': True,
            'stock': {
                'ticker': stock_info.ticker,
                'name': stock_info.name,
                'sector': stock_info.sector,
                'industry': stock_info.industry,
                'country': stock_info.country,
                'current_price': stock_info.current_price,
                'pe_ratio': stock_info.pe_ratio,
                'isin': stock_info.isin,
            },
        }
    else:
        return {'found': False, 'message': f"No stock found for '{query}'"}


@router.get('/{stock_id}/fast-data')
@limiter.limit(settings.rate_limit_market_data)
def get_stock_fast_data(request: Request, stock_id: int, db: Session = Depends(get_db)):
    """
    Get fast stock data using fast_info (optimized for speed)
    Returns basic price, volume, and market data without detailed financials
    """
    stock = db.query(StockModel).filter(StockModel.id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    # Get fast data directly (no caching needed for basic price data)
    from backend.app.services.yfinance_service import get_fast_stock_data

    fast_data = get_fast_stock_data(stock.ticker_symbol)

    if not fast_data:
        raise HTTPException(status_code=400, detail='Could not fetch fast data for this stock')

    return fast_data


@router.post('/earnings-batch', response_model=schemas.EarningsBatchResponse)
@limiter.limit(settings.rate_limit_market_data)
def get_earnings_batch(
    request: Request,
    payload: schemas.EarningsBatchRequest,
    db: Session = Depends(get_db),
):
    """Earnings-Kalender für mehrere Aktien in einer Anfrage.

    Fehler oder fehlende Daten je Aktie bleiben als eigenes Ergebnis
    auswertbar, statt die gesamte Antwort zu verwerfen.
    """
    if len(payload.stock_ids) > settings.max_bulk_identifiers:
        raise HTTPException(
            status_code=400,
            detail=f'Maximal {settings.max_bulk_identifiers} Aktien pro Batch-Anfrage erlaubt',
        )

    unique_ids = list(dict.fromkeys(payload.stock_ids))
    stocks = {
        stock.id: stock
        for stock in db.query(StockModel).filter(StockModel.id.in_(unique_ids)).all()
    }

    results: List[Optional[schemas.EarningsBatchItem]] = [None] * len(unique_ids)
    fetch_jobs = []
    for index, stock_id in enumerate(unique_ids):
        stock = stocks.get(stock_id)
        if stock is None:
            results[index] = schemas.EarningsBatchItem(
                stock_id=stock_id,
                ticker_symbol='',
                name='',
                status='not_found',
                message='Stock not found',
            )
        else:
            fetch_jobs.append((index, stock))

    if fetch_jobs:
        workers = min(EARNINGS_BATCH_MAX_WORKERS, len(fetch_jobs))
        with ThreadPoolExecutor(max_workers=workers) as pool:
            futures = {
                pool.submit(
                    _fetch_earnings_item,
                    stock.id,
                    stock.ticker_symbol,
                    stock.name or '',
                ): index
                for index, stock in fetch_jobs
            }
            for future, index in futures.items():
                try:
                    results[index] = future.result()
                except Exception:
                    logger.exception('Error fetching earnings batch item at index=%s', index)
                    stock = fetch_jobs[[job[0] for job in fetch_jobs].index(index)][1]
                    results[index] = schemas.EarningsBatchItem(
                        stock_id=stock.id,
                        ticker_symbol=stock.ticker_symbol,
                        name=stock.name or '',
                        status='error',
                        message='Could not fetch calendar/earnings data',
                    )

    final_results = [item for item in results if item is not None]

    ok_count = sum(1 for item in final_results if item.status == 'ok')
    return schemas.EarningsBatchResponse(
        results=final_results,
        requested_count=len(unique_ids),
        ok_count=ok_count,
        failed_count=len(final_results) - ok_count,
    )


@router.get('/{stock_id}/calendar')
@limiter.limit(settings.rate_limit_market_data)
def get_stock_calendar(request: Request, stock_id: int, db: Session = Depends(get_db)):
    """
    Get earnings calendar and related calendar info for a stock (via yfinance service)
    """
    stock = db.query(StockModel).filter(StockModel.id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    try:
        cal = get_stock_calendar_and_earnings(stock.ticker_symbol)
        if not cal:
            raise HTTPException(status_code=400, detail='Could not fetch calendar/earnings data')
        return cal
    except HTTPException:
        raise
    except Exception as e:
        logger.error(f'Error in calendar endpoint for {stock.ticker_symbol}: {e}')
        raise HTTPException(status_code=500, detail='Internal error fetching calendar data')


@router.get('/{stock_id}/extended-data', response_model=schemas.ExtendedStockData)
@limiter.limit(settings.rate_limit_market_data)
def get_stock_extended_data(
    request: Request,
    stock_id: int,
    force_refresh: bool = Query(False, description='Force refresh cache'),
    db: Session = Depends(get_db),
):
    """
    Get extended stock data including financial ratios, cashflow, dividends, and risk metrics
    Uses intelligent caching to improve performance
    Optimized: Uses fast_info for basic data, info only for detailed financials
    """
    stock = db.query(StockModel).filter(StockModel.id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    # Use cache service to get data (call safely in case implementation is missing)
    cache_service = StockDataCacheService(db)
    _getter = getattr(cache_service, 'get_cached_extended_data', None)
    if not callable(_getter):
        logging.warning(
            f'Cache service missing method get_cached_extended_data; cache_service={type(cache_service)}; attrs={[a for a in dir(cache_service) if not a.startswith("__")][:50]}'
        )
        cached_data, cache_hit = None, False
    else:
        cached_data, cache_hit = _getter(stock_id, force_refresh)

    if not cached_data or not cached_data.get('extended_data'):
        raise HTTPException(status_code=400, detail='Could not fetch extended data for this stock')

    extended_data = cached_data['extended_data']
    # If cache exists but key fields are missing (old cache), try to fetch fresh data
    try:
        fr_missing = False
        fr = extended_data.get('financial_ratios', {}) or {}
        if fr.get('eps') is None:
            fr_missing = True
        if (
            extended_data.get('book_value') is None
            and extended_data.get('bookValue') is None
            and extended_data.get('bookValuePerShare') is None
        ):
            fr_missing = True
        # also check volume averages
        vol = extended_data.get('volume_data', {}) or {}
        if vol.get('average_volume') is None or vol.get('average_volume_10days') is None:
            fr_missing = True

        if fr_missing and not force_refresh and not cache_hit:
            # attempt to fetch fresh extended data and prefer non-cached values
            try:
                fresh = get_extended_stock_data(stock.ticker_symbol)
                if fresh:
                    # merge fresh values into extended_data, favor fresh
                    merged = dict(extended_data)
                    for k, v in fresh.items():
                        if v is not None:
                            merged[k] = v
                    extended_data = merged
            except Exception:
                pass
    except Exception:
        # non-fatal: continue with cached data
        pass

    return build_extended_stock_data(extended_data) or schemas.ExtendedStockData()


@router.get('/{stock_id}/price-history', response_model=schemas.HistoricalPriceResponse)
def get_stock_price_history(
    stock_id: int,
    start_date: Optional[date] = Query(None, description='Start date (YYYY-MM-DD)'),
    end_date: Optional[date] = Query(None, description='End date (YYYY-MM-DD)'),
    limit: Optional[int] = Query(None, ge=1, description='Limit number of records'),
    db: Session = Depends(get_db),
):
    """
    Get historical price data for a stock
    """
    stock = db.query(StockModel).filter(StockModel.id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    historical_service = HistoricalPriceService(db)
    prices = historical_service.get_historical_prices(
        stock_id, start_date=start_date, end_date=end_date, limit=limit
    )

    if not prices:
        return schemas.HistoricalPriceResponse(
            stock_id=stock_id,
            ticker_symbol=stock.ticker_symbol,
            count=0,
            date_range={'start': None, 'end': None},
            data=[],
        )

    dates = [p.date for p in prices]
    return schemas.HistoricalPriceResponse(
        stock_id=stock_id,
        ticker_symbol=stock.ticker_symbol,
        count=len(prices),
        date_range={
            'start': min(dates).strftime('%Y-%m-%d'),
            'end': max(dates).strftime('%Y-%m-%d'),
        },
        data=prices,
    )


@router.post('/{stock_id}/price-history/refresh', response_model=schemas.RefreshResultResponse)
@limiter.limit(settings.rate_limit_market_data)
def refresh_stock_price_history(
    request: Request,
    stock_id: int,
    period: str = Query('7d', description='Period to refresh (7d, 1mo, 3mo, 6mo, 1y, max)'),
    force_refresh: bool = Query(
        False,
        description='Re-fetch the full period window instead of only missing bars',
    ),
    db: Session = Depends(get_db),
):
    """
    Refresh historical price data for a stock.

    By default only bars missing from the database are fetched; pass
    ``force_refresh=true`` to re-download and upsert the full period window.
    """
    try:
        period = validate_refresh_period(period)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc))

    stock = db.query(StockModel).filter(StockModel.id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    historical_service = HistoricalPriceService(db)

    # For short periods, use update_recent_prices
    if period in ['7d', '1d', '5d'] and not force_refresh:
        days = int(period.replace('d', ''))
        result = historical_service.update_recent_prices(stock_id, days=days)
    else:
        result = historical_service.load_and_save_historical_prices(
            stock_id, period=period, force_refresh=force_refresh
        )

    if not result.get('success'):
        raise HTTPException(status_code=500, detail='Fehler beim Aktualisieren der Kurshistorie')

    return {
        'success': True,
        'stock_id': stock_id,
        'ticker_symbol': stock.ticker_symbol,
        'records_updated': result.get('count', 0),
        'message': f'Successfully refreshed {result.get("count", 0)} price records',
    }


@router.post('/{stock_id}/update-market-data', response_model=Dict[str, Any])
@limiter.limit(settings.rate_limit_market_data)
def update_market_data(
    request: Request,
    stock_id: int,
    db: Session = Depends(get_db),
):
    from backend.app.services.stock_market_update_service import (
        StockMarketUpdateService,
    )

    try:
        return StockMarketUpdateService(db).update(stock_id)
    except HTTPException:
        raise
    except Exception as exc:
        logger.exception('Error updating market data for stock_id=%s', stock_id)
        raise HTTPException(
            status_code=500,
            detail='Fehler beim Aktualisieren der Marktdaten',
        )
