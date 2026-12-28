from pydantic import BaseModel, Field, ConfigDict
from typing import Optional, List, Literal
from datetime import datetime
from .price_data import StockData


# Stock schemas
class StockBase(BaseModel):
    """Base schema for stock master data (Stammdaten)"""

    isin: Optional[str] = None
    wkn: Optional[str] = None
    ticker_symbol: str
    name: str
    country: Optional[str] = None
    industry: Optional[str] = None
    sector: Optional[str] = None
    business_summary: Optional[str] = None


class StockCreate(StockBase):
    """Create stock with watchlist assignment"""

    watchlist_id: int
    observation_reasons: List[str] = Field(default_factory=list)
    observation_notes: Optional[str] = None
    exchange: Optional[str] = None
    currency: Optional[str] = None
    expiry_enabled: bool = False
    expiry_date: Optional[datetime] = None


class StockCreateByTicker(BaseModel):
    """Schema für das Hinzufügen einer Aktie nur mit Ticker-Symbol"""

    ticker_symbol: str
    watchlist_id: int
    observation_reasons: List[str] = Field(default_factory=list)
    observation_notes: Optional[str] = None
    expiry_enabled: bool = False
    expiry_date: Optional[datetime] = None


class StockUpdate(BaseModel):
    # Master data fields
    isin: Optional[str] = None
    wkn: Optional[str] = None
    ticker_symbol: Optional[str] = None
    name: Optional[str] = None
    country: Optional[str] = None
    industry: Optional[str] = None
    sector: Optional[str] = None
    business_summary: Optional[str] = None
    # Watchlist-specific fields
    observation_reasons: Optional[List[str]] = None
    observation_notes: Optional[str] = None
    exchange: Optional[str] = None
    currency: Optional[str] = None
    position: Optional[int] = None
    expiry_enabled: Optional[bool] = None
    expiry_date: Optional[datetime] = None


class StockMove(BaseModel):
    target_watchlist_id: int
    position: Optional[int] = None


class StockCopy(BaseModel):
    target_watchlist_id: int
    position: Optional[int] = None


class StockInWatchlistBase(BaseModel):
    """Base schema for stock-watchlist association"""

    exchange: Optional[str] = None
    currency: Optional[str] = None
    observation_reasons: List[str] = Field(default_factory=list)
    observation_notes: Optional[str] = None
    position: int = 0
    expiry_enabled: bool = False
    expiry_date: Optional[datetime] = None


class StockInWatchlistCreate(StockInWatchlistBase):
    """Create stock-watchlist association"""

    watchlist_id: int
    stock_id: int


class StockInWatchlistUpdate(BaseModel):
    """Update stock-watchlist association"""

    exchange: Optional[str] = None
    currency: Optional[str] = None
    observation_reasons: Optional[List[str]] = None
    observation_notes: Optional[str] = None
    position: Optional[int] = None
    expiry_enabled: Optional[bool] = None
    expiry_date: Optional[datetime] = None


class StockInWatchlist(StockInWatchlistBase):
    """Stock-watchlist association response"""

    id: int
    watchlist_id: int
    stock_id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)


class Stock(StockBase):
    """Stock response schema - includes watchlist context for API compatibility"""

    id: int
    # These fields are populated from StockInWatchlist for API compatibility
    watchlist_id: Optional[int] = None  # Current watchlist context
    position: Optional[int] = None  # Position in current watchlist
    observation_reasons: List[str] = Field(default_factory=list)  # From StockInWatchlist
    observation_notes: Optional[str] = None  # From StockInWatchlist
    exchange: Optional[str] = None  # From StockInWatchlist
    currency: Optional[str] = None  # From StockInWatchlist
    watchlist_added_at: Optional[datetime] = None
    expiry_enabled: bool = False
    expiry_date: Optional[datetime] = None
    created_at: datetime
    updated_at: datetime
    latest_data: Optional[StockData] = (
        None  # Populated from stock_price_data and stock_fundamental_data
    )
    ir_website: Optional[str] = None  # Populated from ExtendedStockDataCache
    is_active: bool = True

    model_config = ConfigDict(from_attributes=True)


class BulkStockAddRequest(BaseModel):
    watchlist_id: int
    identifiers: List[str]
    identifier_type: Literal['auto', 'ticker', 'isin'] = 'auto'
    expiry_enabled: bool = False
    expiry_date: Optional[datetime] = None


class BulkStockAddItem(BaseModel):
    identifier: str
    resolved_ticker: Optional[str] = None
    status: Literal['created', 'exists', 'not_found', 'invalid', 'error']
    message: Optional[str] = None
    stock: Optional[Stock] = None


class BulkStockAddResponse(BaseModel):
    watchlist_id: int
    results: List[BulkStockAddItem]
    created_count: int
    failed_count: int
