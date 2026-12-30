from datetime import datetime, timezone
from sqlalchemy import (
    Integer,
    String,
    DateTime,
    ForeignKey,
    Boolean,
    Text,
    JSON,
    UniqueConstraint,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.database import Base


class Watchlist(Base):
    """Watchlist model for organizing stocks"""

    __tablename__ = 'watchlists'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    description: Mapped[str | None] = mapped_column(String, nullable=True)
    expiry_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default='false'
    )
    expiry_date: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    stocks = relationship(
        'Stock',
        secondary='stocks_in_watchlist',
        back_populates='watchlists',
        viewonly=True,
    )
    stock_watchlist_entries = relationship(
        'StockInWatchlist', back_populates='watchlist', cascade='all, delete-orphan'
    )


class StockInWatchlist(Base):
    """Association table for stocks in watchlists (n:m relationship)"""

    __tablename__ = 'stocks_in_watchlist'
    __table_args__ = (
        UniqueConstraint('watchlist_id', 'stock_id', name='uq_watchlist_stock'),
        Index('idx_watchlist_position', 'watchlist_id', 'position'),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    watchlist_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('watchlists.id', ondelete='CASCADE'), nullable=False
    )
    stock_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False
    )
    position: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    exchange: Mapped[str | None] = mapped_column(String, nullable=True)  # e.g., "XETRA", "NASDAQ"
    currency: Mapped[str | None] = mapped_column(String, nullable=True)  # e.g., "EUR", "USD"
    observation_reasons: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    observation_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    expiry_enabled: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=False, server_default='false'
    )
    expiry_date: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    watchlist = relationship('Watchlist', back_populates='stock_watchlist_entries')
    stock = relationship('Stock', back_populates='watchlist_entries')


class WatchlistExpiryNotification(Base):
    """Persisted decision requested when a stock or watchlist reaches its expiry date."""

    __tablename__ = 'watchlist_expiry_notifications'
    __table_args__ = (Index('idx_expiry_notification_status', 'status'),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    target_type: Mapped[str] = mapped_column(String, nullable=False)  # stock or watchlist
    watchlist_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey('watchlists.id', ondelete='SET NULL'), nullable=True
    )
    stock_watchlist_id: Mapped[int | None] = mapped_column(
        Integer,
        ForeignKey('stocks_in_watchlist.id', ondelete='SET NULL'),
        nullable=True,
    )
    stock_id: Mapped[int | None] = mapped_column(
        Integer, ForeignKey('stocks.id', ondelete='SET NULL'), nullable=True
    )
    due_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)
    status: Mapped[str] = mapped_column(
        String, nullable=False, default='pending', server_default='pending'
    )
    resolved_action: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    resolved_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)

    watchlist = relationship('Watchlist')
    stock_watchlist = relationship('StockInWatchlist')
    stock = relationship('Stock')
