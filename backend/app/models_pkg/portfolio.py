from datetime import date, datetime, timezone
from sqlalchemy import (
    Integer,
    String,
    Float,
    DateTime,
    ForeignKey,
    UniqueConstraint,
    Date,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.database import Base


DEFAULT_PORTFOLIO_NAME = 'Mein Portfolio'


class Portfolio(Base):
    """Container for holdings. v1 uses a single default row (DEFAULT_PORTFOLIO_NAME)."""

    __tablename__ = 'portfolios'

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    name: Mapped[str] = mapped_column(String, unique=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    holdings = relationship('Holding', back_populates='portfolio', cascade='all, delete-orphan')


class Holding(Base):
    """Current portfolio position. One row per stock (not a transaction ledger).

    Inventory rules (do not replace with FIFO, unweighted averages, or in-place
    average edits — correction is delete + recreate):

    - One row per stock in a portfolio (unique portfolio_id + stock_id).
    - quantity is the sum of buys.
    - purchase_price is the *quantity-weighted* average of buy prices:
      p_bar = sum(n_i * p_i) / sum(n_i). Not an unweighted mean of prices.
    - purchase_date is the date of the *first* buy and must stay unchanged on
      subsequent buys (Nachkauf). Nachkauf payloads must not overwrite it.
    - Current price, market value, and P/L are computed at read time; they are
      not stored here.
    """

    __tablename__ = 'holdings'
    __table_args__ = (
        UniqueConstraint('portfolio_id', 'stock_id', name='uq_portfolio_stock'),
        Index('idx_holding_portfolio', 'portfolio_id'),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    portfolio_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('portfolios.id', ondelete='CASCADE'), nullable=False
    )
    stock_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('stocks.id', ondelete='CASCADE'), nullable=False
    )
    quantity: Mapped[float] = mapped_column(Float, nullable=False)
    purchase_price: Mapped[float] = mapped_column(Float, nullable=False)
    purchase_date: Mapped[date] = mapped_column(Date, nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    portfolio = relationship('Portfolio', back_populates='holdings')
    stock = relationship('Stock', back_populates='holdings')
