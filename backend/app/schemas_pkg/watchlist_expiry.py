from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date




class WatchlistExpiryNotification(BaseModel):
    id: int
    target_type: Literal["stock", "watchlist"]
    watchlist_id: Optional[int] = None
    stock_watchlist_id: Optional[int] = None
    stock_id: Optional[int] = None
    due_at: datetime
    status: Literal["pending", "resolved"]
    resolved_action: Optional[str] = None
    created_at: datetime
    resolved_at: Optional[datetime] = None
    watchlist_name: Optional[str] = None
    stock_name: Optional[str] = None
    ticker_symbol: Optional[str] = None

    class Config:
        from_attributes = True
