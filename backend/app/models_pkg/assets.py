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
            'date',
            postgresql_ops={'date': 'DESC'},
        ),
    )

    id = Column(Integer, primary_key=True, index=True)
    asset_type = Column(Enum(AssetType), nullable=False, index=True)
    ticker_symbol = Column(String, nullable=False, index=True)
    date = Column(Date, nullable=False, index=True)

    # OHLCV data
    open = Column(Float, nullable=True)
    high = Column(Float, nullable=True)
    low = Column(Float, nullable=True)
    close = Column(Float, nullable=False)
    volume = Column(BigInteger, nullable=True)
    adjusted_close = Column(Float, nullable=True)

    # Corporate actions (primarily for stocks)
    dividends = Column(Float, nullable=True, default=0.0)
    stock_splits = Column(Float, nullable=True)

    # Market metadata
    exchange = Column(String, nullable=True)
    currency = Column(String, nullable=True)

    created_at = Column(DateTime, default=datetime.utcnow)
