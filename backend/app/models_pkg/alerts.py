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


class Alert(Base):
    """Alert model for price and metric alerts"""

    __tablename__ = 'alerts'
    __table_args__ = (
        # Optimized index for checking active alerts per stock
        Index('idx_stock_active', 'stock_id', 'is_active'),
    )

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey('stocks.id'), nullable=False, index=True)
    alert_type = Column(
        String, nullable=False
    )  # 'price', 'pe_ratio', 'rsi', 'volatility', 'price_change_percent', 'ma_cross', 'volume_spike', 'earnings', 'composite'
    condition = Column(
        String, nullable=False
    )  # 'above', 'below', 'equals', 'cross_above', 'cross_below', 'before'
    threshold_value = Column(Float, nullable=False)
    timeframe_days = Column(
        Integer, nullable=True
    )  # For percentage changes (e.g., 1 day, 7 days) or earnings days before
    composite_conditions = Column(
        JSON, nullable=True
    )  # For composite alerts: [{"type": "rsi", "condition": "below", "value": 30}, ...]
    is_active = Column(Boolean, default=True)
    last_triggered = Column(DateTime, nullable=True)  # When alert was last triggered
    trigger_count = Column(Integer, default=0)  # How many times triggered
    expiry_date = Column(DateTime, nullable=True)  # Optional expiry date for auto-cleanup
    notes = Column(Text, nullable=True)  # Optional user notes
    created_at = Column(DateTime, default=datetime.utcnow)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)

    # Relationships
    stock = relationship('Stock', back_populates='alerts')
