import logging
from typing import Dict, List, Optional
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import select, func
from sqlalchemy.orm import Session

from backend.app import schemas
from backend.app.models import (
    ExtendedStockDataCache,
    StockPriceData,
)

logger = logging.getLogger(__name__)

ALLOWED_OBSERVATION_REASONS = {
    'chart_technical',
    'earnings',
    'fundamentals',
    'company',
    'industry',
    'economics',
}


def _get_latest_stock_data_batch(
    db: Session,
    stock_ids: List[int],
    cache_map: Optional[Dict[int, ExtendedStockDataCache]] = None,
) -> Dict[int, schemas.StockData]:
    """Lädt den jeweils jüngsten Kurs samt KGV-Cache für mehrere Aktien in zwei Batch-Queries."""
    unique_ids = list(dict.fromkeys(stock_ids))
    if not unique_ids:
        return {}

    latest_dates_sq = (
        select(
            StockPriceData.stock_id,
            func.max(StockPriceData.date).label('max_date'),
        )
        .where(StockPriceData.stock_id.in_(unique_ids))
        .group_by(StockPriceData.stock_id)
        .subquery()
    )
    latest_prices = (
        db.execute(
            select(StockPriceData).join(
                latest_dates_sq,
                (StockPriceData.stock_id == latest_dates_sq.c.stock_id)
                & (StockPriceData.date == latest_dates_sq.c.max_date),
            )
        )
        .scalars()
        .all()
    )
    if not latest_prices:
        return {}

    if cache_map is None:
        price_stock_ids = [price.stock_id for price in latest_prices]
        cache_entries = (
            db.execute(
                select(ExtendedStockDataCache).where(
                    ExtendedStockDataCache.stock_id.in_(price_stock_ids)
                )
            )
            .scalars()
            .all()
        )
        cache_map = {entry.stock_id: entry for entry in cache_entries}

    result: Dict[int, schemas.StockData] = {}
    for latest_price in latest_prices:
        cache = cache_map.get(latest_price.stock_id)
        pe_ratio = None
        if cache and cache.extended_data:
            ratios = cache.extended_data.get('financial_ratios') or {}
            pe_ratio = ratios.get('pe_ratio')
        result[latest_price.stock_id] = schemas.StockData(
            id=latest_price.id,
            stock_id=latest_price.stock_id,
            current_price=latest_price.close,
            pe_ratio=pe_ratio,
            rsi=None,
            volatility=None,
            timestamp=datetime.combine(latest_price.date, datetime.min.time()),
        )
    return result


def _get_latest_stock_data(db: Session, stock_id: int) -> Optional[schemas.StockData]:
    return _get_latest_stock_data_batch(db, [stock_id]).get(stock_id)


def _normalize_observation_reasons(reasons: Optional[List[str]]) -> List[str]:
    if reasons is None:
        return []
    normalized: List[str] = []
    for raw_reason in reasons:
        if raw_reason is None:
            continue
        reason = raw_reason.strip()
        if not reason:
            continue
        if reason not in ALLOWED_OBSERVATION_REASONS:
            raise HTTPException(
                status_code=400,
                detail=f"Invalid observation reason '{raw_reason}'.",
            )
        if reason not in normalized:
            normalized.append(reason)
    return normalized


def _normalize_observation_notes(note) -> Optional[str]:
    if note is None:
        return None
    normalized = str(note).strip()
    return normalized or None
