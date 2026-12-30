from datetime import datetime, timezone
from typing import List, Optional, Dict, Any

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session, joinedload

from backend.app.database import get_db
from backend.app.models import (
    Watchlist,
    StockInWatchlist,
    WatchlistExpiryNotification,
)
from backend.app import schemas

router = APIRouter(prefix='/watchlist-expiry', tags=['watchlist-expiry'])


class ExpiryResolution(BaseModel):
    action: str  # remove, reschedule, disable
    expiry_date: Optional[datetime] = None


def _materialize_due_notifications(db: Session) -> None:
    now = datetime.now(timezone.utc)
    watchlists = (
        db.execute(
            select(Watchlist).where(
                Watchlist.expiry_enabled.is_(True),
                Watchlist.expiry_date.isnot(None),
                Watchlist.expiry_date <= now,
            )
        )
        .scalars()
        .all()
    )
    for watchlist in watchlists:
        exists = (
            db.execute(
                select(WatchlistExpiryNotification).where(
                    WatchlistExpiryNotification.target_type == 'watchlist',
                    WatchlistExpiryNotification.watchlist_id == watchlist.id,
                    WatchlistExpiryNotification.status == 'pending',
                )
            )
            .scalars()
            .first()
        )
        if not exists:
            db.add(
                WatchlistExpiryNotification(
                    target_type='watchlist',
                    watchlist_id=watchlist.id,
                    due_at=watchlist.expiry_date,
                )
            )

    entries = (
        db.execute(
            select(StockInWatchlist).where(
                StockInWatchlist.expiry_enabled.is_(True),
                StockInWatchlist.expiry_date.isnot(None),
                StockInWatchlist.expiry_date <= now,
            )
        )
        .scalars()
        .all()
    )
    for entry in entries:
        exists = (
            db.execute(
                select(WatchlistExpiryNotification).where(
                    WatchlistExpiryNotification.target_type == 'stock',
                    WatchlistExpiryNotification.stock_watchlist_id == entry.id,
                    WatchlistExpiryNotification.status == 'pending',
                )
            )
            .scalars()
            .first()
        )
        if not exists:
            db.add(
                WatchlistExpiryNotification(
                    target_type='stock',
                    watchlist_id=entry.watchlist_id,
                    stock_watchlist_id=entry.id,
                    stock_id=entry.stock_id,
                    due_at=entry.expiry_date,
                )
            )
    db.commit()


def _notification_payload(notification: WatchlistExpiryNotification) -> Dict[str, Any]:
    return {
        'id': notification.id,
        'target_type': notification.target_type,
        'watchlist_id': notification.watchlist_id,
        'stock_watchlist_id': notification.stock_watchlist_id,
        'stock_id': notification.stock_id,
        'due_at': notification.due_at,
        'status': notification.status,
        'resolved_action': notification.resolved_action,
        'created_at': notification.created_at,
        'resolved_at': notification.resolved_at,
        'watchlist_name': notification.watchlist.name if notification.watchlist else None,
        'stock_name': notification.stock.name if notification.stock else None,
        'ticker_symbol': notification.stock.ticker_symbol if notification.stock else None,
    }


@router.get('/notifications', response_model=List[schemas.WatchlistExpiryNotification])
def get_expiry_notifications(
    include_resolved: bool = False,
    db: Session = Depends(get_db),
):
    _materialize_due_notifications(db)
    query = select(WatchlistExpiryNotification).options(
        joinedload(WatchlistExpiryNotification.watchlist),
        joinedload(WatchlistExpiryNotification.stock),
    )
    if not include_resolved:
        query = query.where(WatchlistExpiryNotification.status == 'pending')
    notifications = db.execute(query.order_by(WatchlistExpiryNotification.due_at)).scalars().all()
    return [_notification_payload(item) for item in notifications]


@router.post(
    '/notifications/{notification_id}/resolve',
    response_model=schemas.WatchlistExpiryNotification,
)
def resolve_expiry_notification(
    notification_id: int,
    resolution: ExpiryResolution,
    db: Session = Depends(get_db),
):
    notification = (
        db.execute(
            select(WatchlistExpiryNotification)
            .options(
                joinedload(WatchlistExpiryNotification.watchlist),
                joinedload(WatchlistExpiryNotification.stock),
                joinedload(WatchlistExpiryNotification.stock_watchlist),
            )
            .where(WatchlistExpiryNotification.id == notification_id)
        )
        .scalars()
        .first()
    )
    if not notification:
        raise HTTPException(status_code=404, detail='Expiry notification not found')
    if notification.status != 'pending':
        raise HTTPException(status_code=409, detail='Expiry notification is already resolved')
    if resolution.action not in {'remove', 'reschedule', 'disable'}:
        raise HTTPException(status_code=400, detail='Unsupported expiry resolution')
    if resolution.action == 'reschedule' and not resolution.expiry_date:
        raise HTTPException(status_code=400, detail='expiry_date is required when rescheduling')

    target = (
        notification.watchlist
        if notification.target_type == 'watchlist'
        else notification.stock_watchlist
    )
    if not target:
        notification.status = 'resolved'
        notification.resolved_action = 'remove'
    elif resolution.action == 'remove':
        db.delete(target)
    elif notification.target_type == 'watchlist':
        target.expiry_enabled = resolution.action == 'reschedule'
        target.expiry_date = resolution.expiry_date if resolution.action == 'reschedule' else None
    else:
        target.expiry_enabled = resolution.action == 'reschedule'
        target.expiry_date = resolution.expiry_date if resolution.action == 'reschedule' else None

    notification.status = 'resolved'
    notification.resolved_action = resolution.action
    notification.resolved_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(notification)
    return _notification_payload(notification)
