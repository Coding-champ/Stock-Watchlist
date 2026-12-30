from datetime import datetime, timezone
from sqlalchemy import (
    Integer,
    String,
    Float,
    DateTime,
    ForeignKey,
    Boolean,
    Text,
    JSON,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship
from backend.app.database import Base


class Alert(Base):
    """Alert model for price and metric alerts"""

    __tablename__ = 'alerts'
    __table_args__ = (
        # Optimized index for checking active alerts per stock
        Index('idx_stock_active', 'stock_id', 'is_active'),
    )

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    stock_id: Mapped[int] = mapped_column(
        Integer, ForeignKey('stocks.id'), nullable=False, index=True
    )
    alert_type: Mapped[str] = mapped_column(
        String, nullable=False
    )  # 'price', 'pe_ratio', 'rsi', 'volatility', 'price_change_percent', 'ma_cross', 'volume_spike', 'earnings', 'composite'
    condition: Mapped[str] = mapped_column(
        String, nullable=False
    )  # 'above', 'below', 'equals', 'cross_above', 'cross_below', 'before'
    threshold_value: Mapped[float] = mapped_column(Float, nullable=False)
    timeframe_days: Mapped[int | None] = mapped_column(
        Integer, nullable=True
    )  # For percentage changes (e.g., 1 day, 7 days) or earnings days before
    composite_conditions: Mapped[list | None] = mapped_column(
        JSON, nullable=True
    )  # For composite alerts: [{"type": "rsi", "condition": "below", "value": 30}, ...]
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    last_triggered: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True
    )  # When alert was last triggered
    trigger_count: Mapped[int] = mapped_column(Integer, default=0)  # How many times triggered
    expiry_date: Mapped[datetime | None] = mapped_column(
        DateTime, nullable=True
    )  # Optional expiry date for auto-cleanup
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)  # Optional user notes
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    # Relationships
    stock = relationship('Stock', back_populates='alerts')
