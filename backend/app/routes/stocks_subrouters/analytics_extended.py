from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from typing import Optional
from backend.app.routes.stocks_subrouters.common import (
    _get_latest_stock_data,
    logger,
)
from backend.app import schemas
from backend.app.models import (
    Stock as StockModel,
    StockInWatchlist as StockInWatchlistModel,
)
from backend.app.database import get_db
from backend.app.services.yfinance_service import (
    get_extended_stock_data,
)
from backend.app.services.persistent_cache_service import StockDataCacheService
from backend.app.services.stock_service import (
    build_extended_stock_data,
)
from backend.app.utils.url_utils import normalize_website_url

router = APIRouter(tags=['stocks'])


@router.get('/{stock_id}/detailed', response_model=schemas.StockWithExtendedData)
def get_stock_detailed(
    stock_id: int,
    watchlist_id: Optional[int] = Query(None, ge=1, description='Optional watchlist context'),
    force_refresh: bool = Query(False, description='Force refresh cache'),
    db: Session = Depends(get_db),
):
    """
    Get stock with all extended data for the overview page
    Uses intelligent caching for improved performance
    """
    stock = db.execute(select(StockModel).where(StockModel.id == stock_id)).scalars().first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    # Get watchlist context from StockInWatchlist table
    watchlist_entry = None
    if watchlist_id:
        # Use provided watchlist_id
        watchlist_entry = (
            db.execute(
                select(StockInWatchlistModel).where(
                    StockInWatchlistModel.watchlist_id == watchlist_id,
                    StockInWatchlistModel.stock_id == stock_id,
                )
            )
            .scalars()
            .first()
        )
    else:
        # Fallback: use first watchlist where stock is present
        watchlist_entry = (
            db.execute(
                select(StockInWatchlistModel).where(StockInWatchlistModel.stock_id == stock_id)
            )
            .scalars()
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
    # Use intelligent cache service for performance optimization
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
                # Fallback to direct API call if cache fails
                extended_data = get_extended_stock_data(stock.ticker_symbol)
            else:
                # If cached extended_data exists but lacks key fields (eps/book_value/volume averages), try a fresh fetch
                try:
                    fr = extended_data.get('financial_ratios', {}) or {}
                    vol = extended_data.get('volume_data', {}) or {}
                    missing_keys = (
                        (fr.get('eps') is None)
                        or (
                            extended_data.get('book_value') is None
                            and extended_data.get('bookValue') is None
                            and extended_data.get('bookValuePerShare') is None
                        )
                        or (
                            vol.get('average_volume') is None
                            or vol.get('average_volume_10days') is None
                        )
                    )
                    if missing_keys and not force_refresh and not cache_hit:
                        fresh = get_extended_stock_data(stock.ticker_symbol)
                        if fresh:
                            merged = dict(extended_data)
                            for k, v in fresh.items():
                                if v is not None:
                                    merged[k] = v
                            extended_data = merged
                except Exception:
                    pass
    except Exception as e:
        # If cache fails, fallback to direct yfinance call
        import logging

        try:
            # If cache_service variable exists in scope, include its type and attributes for debugging
            cache_service_type = type(cache_service) if 'cache_service' in locals() else None
            cache_attrs = (
                [a for a in dir(cache_service) if not a.startswith('__')]
                if 'cache_service' in locals()
                else []
            )
        except Exception:
            cache_service_type = None
            cache_attrs = []
        logging.warning(
            f'Cache service failed for stock {stock_id}: {str(e)}; cache_service_type={cache_service_type}; sample_attrs={cache_attrs[:30]}'
        )
        extended_data = get_extended_stock_data(stock.ticker_symbol)

    if not extended_data:
        # Return basic stock data without extended info if all fetch methods fail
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
            'extended_data': None,
        }
        return schemas.StockWithExtendedData(**stock_dict)

    # Create extended data object if available
    extended_data_obj = build_extended_stock_data(extended_data)

    # Create response object
    stock_dict = {
        'id': stock.id,
        'isin': stock.isin,
        'ticker_symbol': stock.ticker_symbol,
        'name': stock.name,
        'country': stock.country,
        'industry': stock.industry,
        'sector': stock.sector,
        # ir_website will be populated from extended_data if present
        'ir_website': None,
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
    }
    # Try to populate ir_website from extended_data (multiple possible keys)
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
        # fallback to cache attached to stock model if available
        if not ir_website:
            try:
                cache_entry = getattr(stock, 'extended_cache', None)
                if cache_entry and getattr(cache_entry, 'extended_data', None):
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
        stock_dict['ir_website'] = ir_website
    except Exception:
        # don't fail response if website extraction fails
        pass

    return schemas.StockWithExtendedData(**stock_dict)


from backend.app.routes.stocks_subrouters import analytics_calculated

router.include_router(analytics_calculated.router)
