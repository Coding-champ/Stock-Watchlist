from fastapi import APIRouter, BackgroundTasks, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from typing import Optional
from backend.app.routes.stocks_subrouters.common import (
    _get_latest_stock_data,
    _normalize_observation_notes,
    _normalize_observation_reasons,
)
from backend.app import schemas
from backend.app.models import (
    Stock as StockModel,
    StockInWatchlist as StockInWatchlistModel,
)
from backend.app.database import get_db
from backend.app.services.stock_service import (
    StockService,
    get_watchlist_entry_timestamp,
)

router = APIRouter(tags=['stocks'])


@router.post('/', response_model=schemas.Stock, status_code=201)
def create_stock(
    stock: schemas.StockCreate,
    load_historical: bool = Query(True, description='Load historical price data'),
    load_fundamentals: bool = Query(True, description='Load fundamental data'),
    background_tasks: BackgroundTasks = None,
    db: Session = Depends(get_db),
):
    """
    Add a stock to a watchlist
    Automatically loads historical price data and fundamental data
    """
    ticker_symbol = stock.ticker_symbol.strip().upper()
    observation_reasons = _normalize_observation_reasons(stock.observation_reasons)
    observation_notes = _normalize_observation_notes(stock.observation_notes)

    if not ticker_symbol:
        raise HTTPException(status_code=400, detail='Ticker symbol is required')

    # Use new StockService
    stock_service = StockService(db)

    result = stock_service.create_stock_with_watchlist(
        ticker_symbol=ticker_symbol,
        watchlist_id=stock.watchlist_id,
        observation_reasons=observation_reasons,
        observation_notes=observation_notes,
        exchange=stock.exchange if hasattr(stock, 'exchange') else None,
        currency=stock.currency if hasattr(stock, 'currency') else None,
        expiry_enabled=stock.expiry_enabled,
        expiry_date=stock.expiry_date,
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


@router.put('/{stock_id}', response_model=schemas.Stock)
def update_stock(
    stock_id: int,
    stock: schemas.StockUpdate,
    watchlist_id: Optional[int] = Query(
        None, ge=1, description='Watchlist context for observation data'
    ),
    db: Session = Depends(get_db),
):
    """
    Update a stock's master data and/or watchlist-specific data
    """
    stock_service = StockService(db)

    update_data = stock.model_dump(exclude_unset=True)

    # Separate master data from watchlist-specific data
    master_data = {}
    watchlist_data = {}

    master_fields = [
        'name',
        'isin',
        'wkn',
        'country',
        'industry',
        'sector',
        'business_summary',
    ]
    watchlist_fields = [
        'observation_reasons',
        'observation_notes',
        'exchange',
        'currency',
        'position',
        'expiry_enabled',
        'expiry_date',
    ]

    for field, value in update_data.items():
        if field in master_fields:
            master_data[field] = value
        elif field in watchlist_fields:
            if field == 'observation_reasons':
                watchlist_data[field] = _normalize_observation_reasons(value)
            elif field == 'observation_notes':
                watchlist_data[field] = _normalize_observation_notes(value)
            else:
                watchlist_data[field] = value

    # Update master data if provided
    if master_data:
        updated_stock = stock_service.update_stock_master_data(stock_id, master_data)
        if not updated_stock:
            raise HTTPException(status_code=404, detail='Stock not found')

    # Update watchlist-specific data if provided and watchlist_id given
    if watchlist_data and watchlist_id:
        updated_entry = stock_service.update_watchlist_entry(watchlist_id, stock_id, watchlist_data)
        if not updated_entry:
            raise HTTPException(status_code=404, detail='Stock not in this watchlist')

    # Return updated stock with watchlist context
    db_stock = db.execute(select(StockModel).where(StockModel.id == stock_id)).scalars().first()

    if watchlist_id:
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

        if watchlist_entry:
            db_stock.watchlist_id = watchlist_entry.watchlist_id
            db_stock.position = watchlist_entry.position
            db_stock.observation_reasons = watchlist_entry.observation_reasons
            db_stock.observation_notes = watchlist_entry.observation_notes
            db_stock.exchange = watchlist_entry.exchange
            db_stock.currency = watchlist_entry.currency
            db_stock.watchlist_added_at = get_watchlist_entry_timestamp(watchlist_entry)

    return db_stock


@router.put('/{stock_id}/move', response_model=schemas.Stock)
def move_stock(
    stock_id: int,
    move_data: schemas.StockMove,
    source_watchlist_id: int = Query(..., ge=1, description='Source watchlist ID'),
    db: Session = Depends(get_db),
):
    """Move a stock to another watchlist"""
    stock_service = StockService(db)

    # Check if target is same as source
    if source_watchlist_id == move_data.target_watchlist_id:
        raise HTTPException(
            status_code=400, detail='Aktie befindet sich bereits in dieser Watchlist.'
        )

    # Try to copy to target watchlist
    new_entry = stock_service.copy_stock_to_watchlist(
        source_watchlist_id=source_watchlist_id,
        stock_id=stock_id,
        target_watchlist_id=move_data.target_watchlist_id,
        position=move_data.position,
    )

    if not new_entry:
        raise HTTPException(status_code=404, detail='Stock or watchlist not found')

    # Remove from source watchlist
    removed = stock_service.remove_stock_from_watchlist(source_watchlist_id, stock_id)
    if not removed:
        # Rollback the copy
        db.rollback()
        raise HTTPException(status_code=500, detail='Failed to remove from source watchlist')

    # Return stock with new watchlist context
    db_stock = db.execute(select(StockModel).where(StockModel.id == stock_id)).scalars().first()
    db_stock.watchlist_id = new_entry.watchlist_id
    db_stock.position = new_entry.position
    db_stock.observation_reasons = new_entry.observation_reasons
    db_stock.observation_notes = new_entry.observation_notes
    db_stock.exchange = new_entry.exchange
    db_stock.currency = new_entry.currency

    return db_stock


@router.post('/{stock_id}/copy', response_model=schemas.Stock, status_code=201)
def copy_stock(
    stock_id: int,
    copy_data: schemas.StockCopy,
    source_watchlist_id: int = Query(..., ge=1, description='Source watchlist ID'),
    db: Session = Depends(get_db),
):
    """Copy a stock to another watchlist"""
    stock_service = StockService(db)

    # Check if target is same as source
    if source_watchlist_id == copy_data.target_watchlist_id:
        raise HTTPException(
            status_code=400, detail='Aktie befindet sich bereits in dieser Watchlist.'
        )

    already_in_target = (
        db.execute(
            select(StockInWatchlistModel).where(
                StockInWatchlistModel.watchlist_id == copy_data.target_watchlist_id,
                StockInWatchlistModel.stock_id == stock_id,
            )
        )
        .scalars()
        .first()
    )
    if already_in_target:
        raise HTTPException(
            status_code=409, detail='Aktie ist schon in der Ziel-Watchlist vorhanden!'
        )

    new_entry = stock_service.copy_stock_to_watchlist(
        source_watchlist_id=source_watchlist_id,
        stock_id=stock_id,
        target_watchlist_id=copy_data.target_watchlist_id,
        position=copy_data.position,
    )

    if not new_entry:
        raise HTTPException(status_code=404, detail='Aktie ist nicht in der Quell-Watchlist.')

    # Return stock with new watchlist context
    db_stock = db.execute(select(StockModel).where(StockModel.id == stock_id)).scalars().first()
    db_stock.watchlist_id = new_entry.watchlist_id
    db_stock.position = new_entry.position
    db_stock.observation_reasons = new_entry.observation_reasons
    db_stock.observation_notes = new_entry.observation_notes
    db_stock.exchange = new_entry.exchange
    db_stock.currency = new_entry.currency

    return db_stock


@router.delete('/{stock_id}', status_code=204)
def delete_stock(
    stock_id: int,
    watchlist_id: Optional[int] = Query(
        None, ge=1, description='If provided, only remove from this watchlist'
    ),
    delete_completely: bool = Query(False, description='Delete stock completely from database'),
    db: Session = Depends(get_db),
):
    """
    Delete a stock from a watchlist or completely from the database

    - If watchlist_id provided: Remove from that specific watchlist
    - If delete_completely=true: Delete stock master data (removes from all watchlists)
    """
    stock_service = StockService(db)

    if delete_completely:
        # Delete stock completely (all watchlists and all data)
        success = stock_service.delete_stock_completely(stock_id)
        if not success:
            raise HTTPException(status_code=404, detail='Stock not found')
    elif watchlist_id:
        # Remove from specific watchlist
        success = stock_service.remove_stock_from_watchlist(watchlist_id, stock_id)
        if not success:
            raise HTTPException(status_code=404, detail='Stock not in this watchlist')
    else:
        raise HTTPException(
            status_code=400,
            detail='Must provide either watchlist_id or set delete_completely=true',
        )

    return None
