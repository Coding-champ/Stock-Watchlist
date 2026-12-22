from sqlalchemy import (
    Column,
    Integer,
    String,
    Float,
    DateTime,
    ForeignKey,
    Boolean,
    Text,
    JSON,
    UniqueConstraint,
    Date,
    BigInteger,
    Index,
    Enum,
)
from sqlalchemy.orm import relationship
from datetime import datetime
from backend.app.database import Base
import enum


class Watchlist(Base):
    """Watchlist model for organizing stocks"""

    __tablename__ = 'watchlists'

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True, nullable=False)
    description = Column(String, nullable=True)
    expiry_enabled = Column(Boolean, nullable=False, default=False, server_default='false')
    expiry_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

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

    id = Column(Integer, primary_key=True, index=True)
    watchlist_id = Column(Integer, ForeignKey('watchlists.id', ondelete='CASCADE'), nullable=False)
    stock_id = Column(Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False)
    position = Column(Integer, default=0, nullable=False)
    exchange = Column(String, nullable=True)  # e.g., "XETRA", "NASDAQ"
    currency = Column(String, nullable=True)  # e.g., "EUR", "USD"
    observation_reasons = Column(JSON, nullable=False, default=list)
    observation_notes = Column(Text, nullable=True)
    expiry_enabled = Column(Boolean, nullable=False, default=False, server_default='false')
    expiry_date = Column(DateTime, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    watchlist = relationship('Watchlist', back_populates='stock_watchlist_entries')
    stock = relationship('Stock', back_populates='watchlist_entries')


class WatchlistExpiryNotification(Base):
    """Persisted decision requested when a stock or watchlist reaches its expiry date."""

    __tablename__ = 'watchlist_expiry_notifications'
    __table_args__ = (Index('idx_expiry_notification_status', 'status'),)

    id = Column(Integer, primary_key=True, index=True)
    target_type = Column(String, nullable=False)  # stock or watchlist
    watchlist_id = Column(Integer, ForeignKey('watchlists.id', ondelete='SET NULL'), nullable=True)
    stock_watchlist_id = Column(
        Integer,
        ForeignKey('stocks_in_watchlist.id', ondelete='SET NULL'),
        nullable=True,
    )
    stock_id = Column(Integer, ForeignKey('stocks.id', ondelete='SET NULL'), nullable=True)
    due_at = Column(DateTime, nullable=False)
    status = Column(String, nullable=False, default='pending', server_default='pending')
    resolved_action = Column(String, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    resolved_at = Column(DateTime, nullable=True)

    watchlist = relationship('Watchlist')
    stock_watchlist = relationship('StockInWatchlist')
    stock = relationship('Stock')
