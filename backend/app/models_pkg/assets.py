from datetime import date, datetime, timezone
from sqlalchemy import (
    Integer,
    String,
    Float,
    DateTime,
    UniqueConstraint,
    Date,
    BigInteger,
    Index,
    Enum,
    desc,
)
from sqlalchemy.orm import Mapped, mapped_column
from backend.app.database import Base

from .core import AssetType


class AssetPriceData(Base):
    """Universal price data table for all asset types (stocks, indices, ETFs, bonds, crypto)"""

    __tablename__ = 'asset_price_data'
    __table_args__ = (
        UniqueConstraint('asset_type', 'ticker_symbol', 'date', name='uq_asset_price_date'),
        Index('idx_asset_type_ticker_date', 'asset_type', 'ticker_symbol', 'date'),
        Index(
            'idx_asset_type_ticker_date_desc',
            'asset_type',
            'ticker_symbol',
            desc('date'),
        ),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    asset_type: Mapped[AssetType] = mapped_column(Enum(AssetType), nullable=False, index=True)
    ticker_symbol: Mapped[str] = mapped_column(String, nullable=False, index=True)
    date: Mapped[date] = mapped_column(Date, nullable=False, index=True)

    # OHLCV data
    open: Mapped[float | None] = mapped_column(Float, nullable=True)
    high: Mapped[float | None] = mapped_column(Float, nullable=True)
    low: Mapped[float | None] = mapped_column(Float, nullable=True)
    close: Mapped[float] = mapped_column(Float, nullable=False)
    volume: Mapped[int | None] = mapped_column(BigInteger, nullable=True)
    adjusted_close: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Corporate actions (primarily for stocks)
    dividends: Mapped[float] = mapped_column(Float, nullable=True, default=0.0)
    stock_splits: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Market metadata
    exchange: Mapped[str | None] = mapped_column(String, nullable=True)
    currency: Mapped[str | None] = mapped_column(String, nullable=True)

    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
