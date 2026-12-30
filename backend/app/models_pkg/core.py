from datetime import datetime, timezone
from enum import Enum

from sqlalchemy import String, DateTime
from sqlalchemy.orm import Mapped, mapped_column
from backend.app.database import Base


class AssetType(Enum):
    """Asset type enumeration for asset_price_data"""

    STOCK = 'stock'
    INDEX = 'index'
    ETF = 'etf'
    BOND = 'bond'
    CRYPTO = 'crypto'


class ApplicationSetting(Base):
    """Global application setting; TODO: add user scoping with authentication later."""

    __tablename__ = 'application_settings'

    key: Mapped[str] = mapped_column(String, primary_key=True)
    value: Mapped[str] = mapped_column(String, nullable=False)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )
