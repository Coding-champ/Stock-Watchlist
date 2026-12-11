import logging
from typing import List, Optional
from datetime import datetime

from fastapi import HTTPException
from sqlalchemy import desc
from sqlalchemy.orm import Session

from backend.app import schemas
from backend.app.models import (
    ExtendedStockDataCache,
    StockPriceData,
)

logger = logging.getLogger(__name__)

ALLOWED_OBSERVATION_REASONS = {
    "chart_technical",
    "earnings",
    "fundamentals",
    "company",
    "industry",
    "economics",
}


def _get_latest_stock_data(db: Session, stock_id: int) -> Optional[schemas.StockData]:
    latest_price = (
        db.query(StockPriceData)
        .filter(StockPriceData.stock_id == stock_id)
        .order_by(desc(StockPriceData.date))
        .first()
    )
    if not latest_price:
        return None

    cache = (
        db.query(ExtendedStockDataCache)
        .filter(ExtendedStockDataCache.stock_id == stock_id)
        .first()
    )

    pe_ratio = None
    timestamp = datetime.combine(latest_price.date, datetime.min.time())
    if cache and cache.extended_data:
        ratios = cache.extended_data.get("financial_ratios") or {}
        pe_ratio = ratios.get("pe_ratio")

    return schemas.StockData(
        id=latest_price.id,
        stock_id=stock_id,
        current_price=latest_price.close,
        pe_ratio=pe_ratio,
        rsi=None,
        volatility=None,
        timestamp=timestamp,
    )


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
