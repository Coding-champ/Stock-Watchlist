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


class Stock(Base):
    """Stock model for master stock data (Stammdaten)"""

    __tablename__ = 'stocks'

    id = Column(Integer, primary_key=True, index=True)
    isin = Column(String, nullable=True, index=True)
    wkn = Column(String, nullable=True, index=True)
    ticker_symbol = Column(String, nullable=False, index=True, unique=True)
    name = Column(String, nullable=False)
    country = Column(String, nullable=True)
    industry = Column(String, nullable=True)
    sector = Column(String, nullable=True)
    business_summary = Column(Text, nullable=True)
    is_active = Column(Boolean, nullable=False, default=True, server_default='true', index=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    watchlists = relationship(
        'Watchlist',
        secondary='stocks_in_watchlist',
        back_populates='stocks',
        viewonly=True,
    )
    watchlist_entries = relationship(
        'StockInWatchlist', back_populates='stock', cascade='all, delete-orphan'
    )
    price_data = relationship(
        'StockPriceData', back_populates='stock', cascade='all, delete-orphan'
    )
    stock_data = relationship('StockData', back_populates='stock', cascade='all, delete-orphan')
    fundamental_data = relationship(
        'StockFundamentalData', back_populates='stock', cascade='all, delete-orphan'
    )
    alerts = relationship('Alert', back_populates='stock', cascade='all, delete-orphan')
    extended_cache = relationship(
        'ExtendedStockDataCache',
        back_populates='stock',
        uselist=False,
        cascade='all, delete-orphan',
    )
    holdings = relationship('Holding', back_populates='stock', cascade='all, delete-orphan')


class StockPriceData(Base):
    """Historical daily price data for stocks"""

    __tablename__ = 'stock_price_data'
    __table_args__ = (
        UniqueConstraint('stock_id', 'date', name='uq_stock_price_date'),
        Index('idx_stock_date', 'stock_id', 'date'),
        # Optimized index for "get latest price" queries (ORDER BY date DESC)
        Index('idx_stock_date_desc', 'stock_id', 'date', postgresql_ops={'date': 'DESC'}),
    )

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False)
    date = Column(Date, nullable=False, index=True)
    open = Column(Float, nullable=True)
    high = Column(Float, nullable=True)
    low = Column(Float, nullable=True)
    close = Column(Float, nullable=False)
    volume = Column(BigInteger, nullable=True)
    adjusted_close = Column(Float, nullable=True)
    dividends = Column(Float, nullable=True, default=0.0)  # Dividend amount on ex-div date
    stock_splits = Column(Float, nullable=True)  # Split ratio (e.g., 2.0 for 2:1 split)
    # Exchange and currency for price rows (nullable to support legacy rows)
    exchange = Column(String, nullable=True)  # e.g., "XETRA", "NASDAQ"
    currency = Column(String, nullable=True)  # e.g., "EUR", "USD"
    created_at = Column(DateTime, default=datetime.utcnow)

    # Relationships
    stock = relationship('Stock', back_populates='price_data')


class StockFundamentalData(Base):
    """Quarterly fundamental financial data for stocks"""

    __tablename__ = 'stock_fundamental_data'
    __table_args__ = (
        UniqueConstraint('stock_id', 'period', name='uq_stock_fundamental_period'),
        Index('idx_stock_period', 'stock_id', 'period'),
    )

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False)
    period = Column(String, nullable=False, index=True)  # e.g., "FY2025Q3"
    period_end_date = Column(Date, nullable=True)

    # Income Statement
    revenue = Column(Float, nullable=True)
    earnings = Column(Float, nullable=True)  # Net Income
    eps_basic = Column(Float, nullable=True)
    eps_diluted = Column(Float, nullable=True)
    shares_outstanding = Column(Float, nullable=True)
    operating_income = Column(Float, nullable=True)
    gross_profit = Column(Float, nullable=True)
    ebitda = Column(Float, nullable=True)

    # Balance Sheet
    total_assets = Column(Float, nullable=True)
    total_liabilities = Column(Float, nullable=True)
    shareholders_equity = Column(Float, nullable=True)
    total_debt = Column(Float, nullable=True)
    total_cash = Column(Float, nullable=True)

    # Cash Flow
    operating_cashflow = Column(Float, nullable=True)
    free_cashflow = Column(Float, nullable=True)

    # Ratios (can be calculated or stored)
    profit_margin = Column(Float, nullable=True)
    operating_margin = Column(Float, nullable=True)
    return_on_equity = Column(Float, nullable=True)
    return_on_assets = Column(Float, nullable=True)
    debt_to_equity = Column(Float, nullable=True)
    current_ratio = Column(Float, nullable=True)
    quick_ratio = Column(Float, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    stock = relationship('Stock', back_populates='fundamental_data')


class StockData(Base):
    """Legacy stock data snapshot (current price and key metrics)."""

    __tablename__ = 'stock_data'

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(
        Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False, index=True
    )
    current_price = Column(Float, nullable=True)
    pe_ratio = Column(Float, nullable=True)
    rsi = Column(Float, nullable=True)
    volatility = Column(Float, nullable=True)
    timestamp = Column(DateTime, default=datetime.utcnow, nullable=False)

    stock = relationship('Stock', back_populates='stock_data')


class ExtendedStockDataCache(Base):
    """Cache model for extended yfinance stock data"""

    __tablename__ = 'extended_stock_data_cache'

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey('stocks.id'), nullable=False, unique=True)

    # Cached data as JSON
    extended_data = Column(JSON, nullable=True)  # Complete extended data from yfinance
    dividends_splits_data = Column(JSON, nullable=True)  # Historical dividends and splits
    calendar_data = Column(JSON, nullable=True)  # Earnings calendar data
    analyst_data = Column(JSON, nullable=True)  # Analyst recommendations and estimates
    holders_data = Column(JSON, nullable=True)  # Institutional and mutual fund holders

    # Cache metadata
    cache_type = Column(String, default='extended')  # Type of cached data
    last_updated = Column(DateTime, default=datetime.utcnow)
    expires_at = Column(DateTime, nullable=False)  # When cache expires
    fetch_success = Column(Boolean, default=True)  # Whether last fetch was successful
    error_message = Column(Text, nullable=True)  # Error message if fetch failed

    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    stock = relationship('Stock', back_populates='extended_cache')
