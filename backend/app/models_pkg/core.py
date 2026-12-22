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


class AssetType(enum.Enum):
    """Asset type enumeration for asset_price_data"""

    STOCK = 'stock'
    INDEX = 'index'
    ETF = 'etf'
    BOND = 'bond'
    CRYPTO = 'crypto'


class ApplicationSetting(Base):
    """Global application setting; TODO: add user scoping with authentication later."""

    __tablename__ = 'application_settings'

    key = Column(String, primary_key=True)
    value = Column(String, nullable=False)
    updated_at = Column(DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
