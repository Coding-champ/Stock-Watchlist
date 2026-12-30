from datetime import date, datetime, timezone
from sqlalchemy import (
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
    desc,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.database import Base


class Stock(Base):
    """Stock model for master stock data (Stammdaten)"""

    __tablename__ = 'stocks'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    isin: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    wkn: Mapped[str | None] = mapped_column(String, nullable=True, index=True)
    ticker_symbol: Mapped[str] = mapped_column(String, nullable=False, index=True, unique=True)
    name: Mapped[str] = mapped_column(String, nullable=False)
    country: Mapped[str | None] = mapped_column(String, nullable=True)
    industry: Mapped[str | None] = mapped_column(String, nullable=True)
    sector: Mapped[str | None] = mapped_column(String, nullable=True)
    business_summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    is_active: Mapped[bool] = mapped_column(
        Boolean, nullable=False, default=True, server_default='true', index=True
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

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
        Index('idx_stock_date_desc', 'stock_id', desc('date')),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    stock_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False
    )
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)
    open: Mapped[float | None] = mapped_column(Float, nullable=True)
    high: Mapped[float | None] = mapped_column(Float, nullable=True)
    low: Mapped[float | None] = mapped_column(Float, nullable=True)
    close: Mapped[float] = mapped_column(Float, nullable=False)
    volume: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    adjusted_close: Mapped[float | None] = mapped_column(Float, nullable=True)
    dividends: Mapped[float] = mapped_column(
        Float, nullable=True, default=0.0
    )  # Dividend amount on ex-div date
    stock_splits: Mapped[float | None] = mapped_column(
        Float, nullable=True
    )  # Split ratio (e.g., 2.0 for 2:1 split)
    # Exchange and currency for price rows (nullable to support legacy rows)
    exchange: Mapped[str | None] = mapped_column(String, nullable=True)  # e.g., "XETRA", "NASDAQ"
    currency: Mapped[str | None] = mapped_column(String, nullable=True)  # e.g., "EUR", "USD"
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )

    # Relationships
    stock = relationship('Stock', back_populates='price_data')


class StockFundamentalData(Base):
    """Quarterly fundamental financial data for stocks"""

    __tablename__ = 'stock_fundamental_data'
    __table_args__ = (
        UniqueConstraint('stock_id', 'period', name='uq_stock_fundamental_period'),
        Index('idx_stock_period', 'stock_id', 'period'),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    stock_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False
    )
    period: Mapped[str] = mapped_column(String, nullable=False, index=True)  # e.g., "FY2025Q3"
    period_end_date: Mapped[date | None] = mapped_column(Date, nullable=True)

    # Income Statement
    revenue: Mapped[float | None] = mapped_column(Float, nullable=True)
    earnings: Mapped[float | None] = mapped_column(Float, nullable=True)  # Net Income
    eps_basic: Mapped[float | None] = mapped_column(Float, nullable=True)
    eps_diluted: Mapped[float | None] = mapped_column(Float, nullable=True)
    shares_outstanding: Mapped[float | None] = mapped_column(Float, nullable=True)
    operating_income: Mapped[float | None] = mapped_column(Float, nullable=True)
    gross_profit: Mapped[float | None] = mapped_column(Float, nullable=True)
    ebitda: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Balance Sheet
    total_assets: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_liabilities: Mapped[float | None] = mapped_column(Float, nullable=True)
    shareholders_equity: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_debt: Mapped[float | None] = mapped_column(Float, nullable=True)
    total_cash: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Cash Flow
    operating_cashflow: Mapped[float | None] = mapped_column(Float, nullable=True)
    free_cashflow: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Ratios (can be calculated or stored)
    profit_margin: Mapped[float | None] = mapped_column(Float, nullable=True)
    operating_margin: Mapped[float | None] = mapped_column(Float, nullable=True)
    return_on_equity: Mapped[float | None] = mapped_column(Float, nullable=True)
    return_on_assets: Mapped[float | None] = mapped_column(Float, nullable=True)
    debt_to_equity: Mapped[float | None] = mapped_column(Float, nullable=True)
    current_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)
    quick_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    stock = relationship('Stock', back_populates='fundamental_data')


class StockData(Base):
    """Legacy stock data snapshot (current price and key metrics)."""

    __tablename__ = 'stock_data'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    stock_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False, index=True
    )
    current_price: Mapped[float | None] = mapped_column(Float, nullable=True)
    pe_ratio: Mapped[float | None] = mapped_column(Float, nullable=True)
    rsi: Mapped[float | None] = mapped_column(Float, nullable=True)
    volatility: Mapped[float | None] = mapped_column(Float, nullable=True)
    timestamp: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc), nullable=False
    )

    stock = relationship('Stock', back_populates='stock_data')


class ExtendedStockDataCache(Base):
    """Cache model for extended yfinance stock data"""

    __tablename__ = 'extended_stock_data_cache'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    stock_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('stocks.id'), nullable=False, unique=True
    )

    # Cached data as JSON
    extended_data: Mapped[dict | None] = mapped_column(
        JSON, nullable=True
    )  # Complete extended data from yfinance
    dividends_splits_data: Mapped[dict | None] = mapped_column(
        JSON, nullable=True
    )  # Historical dividends and splits
    calendar_data: Mapped[dict | None] = mapped_column(
        JSON, nullable=True
    )  # Earnings calendar data
    analyst_data: Mapped[dict | None] = mapped_column(
        JSON, nullable=True
    )  # Analyst recommendations and estimates
    holders_data: Mapped[dict | None] = mapped_column(
        JSON, nullable=True
    )  # Institutional and mutual fund holders

    # Cache metadata
    cache_type: Mapped[str] = mapped_column(String, default='extended')  # Type of cached data
    last_updated: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    expires_at: Mapped[datetime] = mapped_column(DateTime, nullable=False)  # When cache expires
    fetch_success: Mapped[bool] = mapped_column(
        Boolean, default=True
    )  # Whether last fetch was successful
    error_message: Mapped[str | None] = mapped_column(
        Text, nullable=True
    )  # Error message if fetch failed

    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    stock = relationship('Stock', back_populates='extended_cache')
