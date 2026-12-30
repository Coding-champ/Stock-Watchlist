from datetime import date, datetime, timezone
from sqlalchemy import (
    Integer,
    String,
    Float,
    DateTime,
    ForeignKey,
    Text,
    Date,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.database import Base


class MarketIndex(Base):
    """Market index metadata and information"""

    __tablename__ = 'market_indices'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    ticker_symbol: Mapped[str] = mapped_column(
        String, nullable=False, unique=True, index=True
    )  # e.g., "^GSPC", "^DJI", "^GDAXI"
    name: Mapped[str] = mapped_column(String, nullable=False)  # e.g., "S&P 500", "DAX 40"
    region: Mapped[str | None] = mapped_column(
        String, nullable=True
    )  # e.g., "US", "Germany", "Global"
    index_type: Mapped[str | None] = mapped_column(
        String, nullable=True
    )  # e.g., "broad_market", "sector", "style"
    calculation_method: Mapped[str | None] = mapped_column(
        String, nullable=True
    )  # e.g., "market_cap_weighted", "price_weighted"
    benchmark_index: Mapped[str | None] = mapped_column(
        String, nullable=True
    )  # Parent index (e.g., "^GSPC" for sector indices)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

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

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    index_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('market_indices.id', ondelete='CASCADE'), nullable=False
    )
    stock_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False
    )
    weight: Mapped[float | None] = mapped_column(
        Float, nullable=True
    )  # Percentage weight in index (if applicable)
    status: Mapped[str] = mapped_column(
        String, nullable=False, default='active'
    )  # 'active', 'inactive'
    date_added: Mapped[date] = mapped_column(Date, nullable=False)
    date_removed: Mapped[date | None] = mapped_column(Date, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    index = relationship('MarketIndex', back_populates='constituents')
    stock = relationship('Stock')
