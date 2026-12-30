from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import select
from sqlalchemy.orm import Session
from typing import Optional
from fastapi import Request
from backend.app.config import settings
from backend.app.core.rate_limit import limiter
import logging
from backend.app import schemas
from backend.app.models import (
    Stock as StockModel,
)
from backend.app.database import get_db
from backend.app.services.fundamental_data_service import FundamentalDataService

router = APIRouter(tags=['stocks'])


@router.get('/{stock_id}/fundamentals/timeseries')
def get_fundamentals_timeseries(
    stock_id: int,
    metric: str = Query('pe_ratio', description='Metric to return'),
    period: str = Query('5y', description='Period to return'),
    frequency: str = Query('annual', description='annual or quarterly'),
    metrics: Optional[str] = Query(None, description='Comma-separated financial statement metrics'),
    db: Session = Depends(get_db),
):
    from backend.app.services.fundamental_timeseries_service import (
        FundamentalTimeseriesService,
    )

    return FundamentalTimeseriesService(db).get_timeseries(
        stock_id=stock_id,
        metric=metric,
        period=period,
        frequency=frequency,
        metrics=metrics,
    )


@router.get('/{stock_id}/peers')
def get_stock_peers(
    stock_id: int,
    metric: str = Query('market_cap', description='Metric to compare'),
    by: str = Query('sector', description='Group peers by sector or industry'),
    limit: int = Query(10, description='Max number of peers'),
    perf_period: str = Query('1y', description='Performance period'),
    perf_points: int = Query(12, description='Price series points'),
    db: Session = Depends(get_db),
):
    from backend.app.services.stock_peer_service import StockPeerService

    return StockPeerService(db).get_peers(
        stock_id=stock_id,
        metric=metric,
        by=by,
        limit=limit,
        perf_period=perf_period,
        perf_points=perf_points,
    )


@router.get('/{stock_id}/fundamentals', response_model=schemas.FundamentalDataResponse)
def get_stock_fundamentals(
    stock_id: int,
    periods: Optional[int] = Query(None, description='Number of periods to return (default: all)'),
    db: Session = Depends(get_db),
):
    """
    Get quarterly fundamental data for a stock
    """
    stock = db.execute(select(StockModel).where(StockModel.id == stock_id)).scalars().first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    fundamental_service = FundamentalDataService(db)
    fundamentals = fundamental_service.get_fundamental_data(stock_id, periods=periods)

    return schemas.FundamentalDataResponse(
        stock_id=stock_id,
        ticker_symbol=stock.ticker_symbol,
        count=len(fundamentals),
        data=fundamentals,
    )


@router.post('/{stock_id}/fundamentals/refresh', response_model=schemas.RefreshResultResponse)
@limiter.limit(settings.rate_limit_market_data)
def refresh_stock_fundamentals(request: Request, stock_id: int, db: Session = Depends(get_db)):
    """
    Refresh fundamental data for a stock
    """
    stock = db.execute(select(StockModel).where(StockModel.id == stock_id)).scalars().first()
    if not stock:
        raise HTTPException(status_code=404, detail='Stock not found')

    fundamental_service = FundamentalDataService(db)
    result = fundamental_service.load_and_save_fundamental_data(stock_id)

    if not result.get('success'):
        logging.getLogger(__name__).error(
            'Fundamentals refresh failed for stock_id=%s: %s',
            stock_id,
            result.get('error'),
        )
        raise HTTPException(status_code=500, detail='Failed to refresh fundamentals')

    return {
        'success': True,
        'stock_id': stock_id,
        'ticker_symbol': stock.ticker_symbol,
        'records_updated': result.get('count', 0),
        'message': f'Successfully refreshed {result.get("count", 0)} fundamental records',
    }
