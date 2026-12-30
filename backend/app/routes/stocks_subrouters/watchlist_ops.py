from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import select
from sqlalchemy.orm import Session
from fastapi import Request
from backend.app.config import settings
from backend.app.core.rate_limit import limiter
from backend.app.routes.stocks_subrouters.common import (
    _get_latest_stock_data,
    _normalize_observation_notes,
    _normalize_observation_reasons,
)
from backend.app import schemas
from backend.app.models import (
    Watchlist as WatchlistModel,
)
from backend.app.database import get_db
from backend.app.services.stock_service import (
    StockService,
)

router = APIRouter(tags=['stocks'])


@router.post('/add-by-ticker', response_model=schemas.Stock, status_code=201)
def add_stock_by_ticker(
    stock_data: schemas.StockCreateByTicker,
    load_historical: bool = Query(True, description='Load historical data'),
    load_fundamentals: bool = Query(True, description='Load fundamental data'),
    db: Session = Depends(get_db),
):
    """
    Add a stock to a watchlist by ticker symbol only
    The rest of the information is fetched from yfinance
    """
    # Check if watchlist exists
    watchlist = (
        db.execute(select(WatchlistModel).where(WatchlistModel.id == stock_data.watchlist_id))
        .scalars()
        .first()
    )
    if not watchlist:
        raise HTTPException(status_code=404, detail='Watchlist not found')

    ticker_symbol = stock_data.ticker_symbol.strip().upper()
    observation_reasons = _normalize_observation_reasons(stock_data.observation_reasons)
    observation_notes = _normalize_observation_notes(stock_data.observation_notes)

    if not ticker_symbol:
        raise HTTPException(status_code=400, detail='Ticker symbol is required')

    # Use new StockService
    stock_service = StockService(db)

    result = stock_service.create_stock_with_watchlist(
        ticker_symbol=ticker_symbol,
        watchlist_id=stock_data.watchlist_id,
        observation_reasons=observation_reasons,
        observation_notes=observation_notes,
        expiry_enabled=stock_data.expiry_enabled,
        expiry_date=stock_data.expiry_date,
        load_historical=load_historical,
        load_fundamentals=load_fundamentals,
    )

    if not result.get('success'):
        error_msg = result.get('error', 'Unknown error')
        if 'already in' in error_msg.lower():
            raise HTTPException(status_code=409, detail=error_msg)
        elif 'not found' in error_msg.lower():
            raise HTTPException(status_code=404, detail=error_msg)
        else:
            raise HTTPException(status_code=400, detail=error_msg)

    # Get the created stock with watchlist context
    created_stock = result['stock']
    watchlist_entry = result['entry']

    # Attach watchlist context for API compatibility
    created_stock.watchlist_id = watchlist_entry.watchlist_id
    created_stock.position = watchlist_entry.position
    created_stock.observation_reasons = watchlist_entry.observation_reasons
    created_stock.observation_notes = watchlist_entry.observation_notes
    created_stock.exchange = watchlist_entry.exchange
    created_stock.currency = watchlist_entry.currency
    created_stock.expiry_enabled = watchlist_entry.expiry_enabled
    created_stock.expiry_date = watchlist_entry.expiry_date

    # Get latest stock data from new tables
    created_stock.latest_data = _get_latest_stock_data(db, created_stock.id)

    return created_stock


@router.post(
    '/bulk-add',
    response_model=schemas.BulkStockAddResponse,
    status_code=status.HTTP_200_OK,
)
@limiter.limit(settings.rate_limit_market_data)
def bulk_add_stocks(
    request: Request,
    payload: schemas.BulkStockAddRequest,
    load_historical: bool = Query(False, description='Load historical data'),
    load_fundamentals: bool = Query(False, description='Load fundamental data'),
    db: Session = Depends(get_db),
):
    from backend.app.services.stock_bulk_service import StockBulkService

    return StockBulkService(db).bulk_add(
        payload=payload,
        load_historical=load_historical,
        load_fundamentals=load_fundamentals,
    )
