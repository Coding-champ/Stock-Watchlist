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


class MarketIndex(Base):
    """Market index metadata and information"""

    __tablename__ = 'market_indices'

    id = Column(Integer, primary_key=True, index=True)
    ticker_symbol = Column(
        String, nullable=False, unique=True, index=True
    )  # e.g., "^GSPC", "^DJI", "^GDAXI"
    name = Column(String, nullable=False)  # e.g., "S&P 500", "DAX 40"
    region = Column(String, nullable=True)  # e.g., "US", "Germany", "Global"
    index_type = Column(String, nullable=True)  # e.g., "broad_market", "sector", "style"
    calculation_method = Column(
        String, nullable=True
    )  # e.g., "market_cap_weighted", "price_weighted"
    benchmark_index = Column(
        String, nullable=True
    )  # Parent index (e.g., "^GSPC" for sector indices)
    description = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    constituents = relationship(
        'IndexConstituent', back_populates='index', cascade='all, delete-orphan'
    )


class IndexConstituent(Base):
    """Relationship between indices and their constituent stocks with history"""

    __tablename__ = 'index_constituents'
    __table_args__ = (
        Index('idx_index_stock_status', 'index_id', 'stock_id', 'status'),
        Index('idx_index_date_added', 'index_id', 'date_added'),
    )

    id = Column(Integer, primary_key=True, index=True)
    index_id = Column(Integer, ForeignKey('market_indices.id', ondelete='CASCADE'), nullable=False)
    stock_id = Column(Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False)
    weight = Column(Float, nullable=True)  # Percentage weight in index (if applicable)
    status = Column(String, nullable=False, default='active')  # 'active', 'inactive'
    date_added = Column(Date, nullable=False)
    date_removed = Column(Date, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    index = relationship('MarketIndex', back_populates='constituents')
    stock = relationship('Stock')
