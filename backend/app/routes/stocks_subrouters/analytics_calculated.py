from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query, status
from sqlalchemy.orm import Session
from sqlalchemy import desc, asc, func
from typing import List, Optional, Dict, Any
from datetime import datetime, timedelta, date
from fastapi import Request
from backend.app.config import settings
from backend.app.core.rate_limit import limiter
from backend.app.routes.stocks_subrouters.common import (
    _get_latest_stock_data,
    logger,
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


@router.get(
    '/{stock_id}/with-calculated-metrics',
    response_model=schemas.StockWithCalculatedMetrics,
    summary='Get Stock with Calculated Metrics',
    description="""
    Retrieve complete stock information including:
    - Basic stock details (ticker, name, sector, industry)
    - Latest price data
    - Extended financial data (ratios, cashflow, dividends)
    - **Comprehensive calculated metrics** (all 3 phases)
    
    This is a convenience endpoint that combines `/api/stocks/{stock_id}` 
    and `/api/stock-data/{stock_id}/calculated-metrics` into a single response.
    
    **Use Cases:**
    - Stock detail pages requiring complete analysis
    - Dashboard widgets with all metrics
    - Portfolio analysis tools
    
    **Performance:** Cached for 1 hour, typically responds in < 500ms.
    """,
    response_description='Complete stock information with calculated metrics',
    responses={
        200: {
            'description': 'Successfully retrieved stock with metrics',
            'content': {
                'application/json': {
                    'example': {
                        'id': 1,
                        'ticker_symbol': 'AAPL',
                        'name': 'Apple Inc.',
                        'sector': 'Technology',
                        'industry': 'Consumer Electronics',
                        'extended_data': {
                            'business_summary': 'Apple Inc. designs, manufactures...',
                            'financial_ratios': {'pe_ratio': 28.5, 'peg_ratio': 2.1},
                        },
                        'calculated_metrics': {
                            'basic_indicators': {'...': '...'},
                            'valuation_scores': {'...': '...'},
                            'advanced_analysis': {'...': '...'},
                        },
                    }
                }
            },
        },
        404: {
            'description': 'Stock not found',
            'content': {'application/json': {'example': {'detail': 'Stock not found'}}},
        },
    },
    tags=['Stock Analysis', 'Stocks'],
)
def get_stock_with_calculated_metrics(
    stock_id: int,
    watchlist_id: Optional[int] = Query(None, ge=1, description='Optional watchlist context'),
    period: str = Query(
        '1y', description="Historical data period: '1mo', '3mo', '6mo', '1y', '2y'"
    ),
    force_refresh: bool = Query(False, description='Force cache refresh'),
    db: Session = Depends(get_db),
):
    """
    Get complete stock information including all calculated metrics.

    Combines basic stock data, extended financial information, and
    comprehensive calculated metrics in a single API call.
    """
    from backend.app.services import calculated_metrics_service

    stock = db.query(StockModel).filter(StockModel.id == stock_id).first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    # Get watchlist context from StockInWatchlist table
    watchlist_entry = None
    if watchlist_id:
        # Use provided watchlist_id
        watchlist_entry = (
            db.query(StockInWatchlistModel)
            .filter(
                StockInWatchlistModel.watchlist_id == watchlist_id,
                StockInWatchlistModel.stock_id == stock_id,
            )
            .first()
        )
    else:
        # Fallback: use first watchlist where stock is present
        watchlist_entry = (
            db.query(StockInWatchlistModel)
            .filter(StockInWatchlistModel.stock_id == stock_id)
            .first()
        )

    # Set watchlist context attributes on stock object for compatibility
    if watchlist_entry:
        stock.watchlist_id = watchlist_entry.watchlist_id
        stock.position = watchlist_entry.position
        stock.observation_reasons = watchlist_entry.observation_reasons or []
        stock.observation_notes = watchlist_entry.observation_notes
        stock.exchange = watchlist_entry.exchange
        stock.currency = watchlist_entry.currency
    else:
        # Stock exists but not in any watchlist (shouldn't happen normally)
        stock.watchlist_id = None
        stock.position = None
        stock.observation_reasons = []
        stock.observation_notes = None
        stock.exchange = None
        stock.currency = None

    # Attach latest stock data
    # Latest data loaded via _get_latest_stock_data in get_stocks route
    # Get extended data (with caching)
    try:
        cache_service = StockDataCacheService(db)
        _getter = getattr(cache_service, 'get_cached_extended_data', None)
        if not callable(_getter):
            logger.warning(
                f'Cache service missing method get_cached_extended_data; cache_service={type(cache_service)}; attrs={[a for a in dir(cache_service) if not a.startswith("__")][:50]}'
            )
            extended_data = None
        else:
            cached_data, cache_hit = _getter(stock_id, force_refresh)
            extended_data = cached_data.get('extended_data') if cached_data else None

        if not extended_data:
            extended_data = get_extended_stock_data(stock.ticker_symbol)
    except Exception as e:
        logger.warning(f'Cache service failed for stock {stock_id}: {str(e)}')
        extended_data = get_extended_stock_data(stock.ticker_symbol)

    # Create extended data object
    extended_data_obj = build_extended_stock_data(extended_data)

    # Calculate metrics
    calculated_metrics = None
    if extended_data:
        try:
            # Flatten extended_data for metrics calculation
            stock_data = {}
            for key, value in extended_data.items():
                if isinstance(value, dict):
                    for sub_key, sub_value in value.items():
                        stock_data[sub_key] = sub_value
                else:
                    stock_data[key] = value

            # Get historical prices
            from backend.app.services.yfinance_service import (
                get_historical_prices,
                get_analyst_data,
            )

            historical_prices = get_historical_prices(stock.ticker_symbol, period)

            # Get analyst data if available
            try:
                analyst_data = get_analyst_data(stock.ticker_symbol)
                if analyst_data:
                    stock_data['price_targets'] = analyst_data.get('price_targets')
                    stock_data['recommendations'] = analyst_data.get('recommendations', [])
            except Exception as e:
                logger.warning(f'Could not fetch analyst data for {stock.ticker_symbol}: {e}')
                stock_data['price_targets'] = None
                stock_data['recommendations'] = []

            # Calculate all metrics
            metrics_dict = calculated_metrics_service.calculate_all_metrics(
                stock_data, historical_prices, display_period=period
            )

            # Convert to schema
            calculated_metrics = schemas.CalculatedMetrics(**metrics_dict)

        except Exception as e:
            logger.error(f'Error calculating metrics for stock {stock_id}: {str(e)}')
            # Return without calculated metrics if calculation fails

    # Create response object
    stock_dict = {
        'id': stock.id,
        'isin': stock.isin,
        'ticker_symbol': stock.ticker_symbol,
        'name': stock.name,
        'country': stock.country,
        'industry': stock.industry,
        'sector': stock.sector,
        'watchlist_id': stock.watchlist_id,
        'position': stock.position,
        'observation_reasons': stock.observation_reasons,
        'observation_notes': stock.observation_notes,
        'exchange': stock.exchange,
        'currency': stock.currency,
        'created_at': stock.created_at,
        'updated_at': stock.updated_at,
        'stock_data': [],
        'latest_data': _get_latest_stock_data(db, stock.id),
        'extended_data': extended_data_obj,
        'calculated_metrics': calculated_metrics,
    }
    # Try to populate ir_website for this combined endpoint as well
    try:
        ir_website = None
        if extended_data and isinstance(extended_data, dict):
            ir_website = (
                extended_data.get('irWebsite')
                or extended_data.get('ir_website')
                or extended_data.get('website')
                or (extended_data.get('info_full') or {}).get('website')
            )
            ir_website = normalize_website_url(ir_website)
        if not ir_website:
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
            except Exception:
                ir_website = ir_website
        if ir_website:
            stock_dict['ir_website'] = ir_website
    except Exception:
        pass

    return schemas.StockWithCalculatedMetrics(**stock_dict)


@router.get('/{stock_id}/benchmark-comparison', response_model=Dict[str, Any])
def get_benchmark_comparison(
    stock_id: int,
    index_symbol: str = Query('^GSPC', description='Benchmark index ticker (e.g. ^GSPC)'),
    period: str = Query('1y', description='Period window (1mo,3mo,6mo,1y,2y,5y)'),
    db: Session = Depends(get_db),
):
    """Return benchmark comparison metrics: beta, correlation, relative performance series, drawdowns.

    Period is mapped to trading day approximations. If insufficient data is available an error message is returned.
    """
    try:
        comparison_service = ComparisonService(db)
        result = comparison_service.benchmark_comparison(
            stock_id=stock_id, index_symbol=index_symbol, period=period
        )
        if result.get('error'):
            raise HTTPException(status_code=404, detail=result['error'])
        return result
    except HTTPException:
        raise
    except Exception as e:
        logging.getLogger(__name__).error(f'Error in benchmark comparison: {e}')
        raise HTTPException(
            status_code=500, detail='Internal error calculating benchmark comparison'
        )
