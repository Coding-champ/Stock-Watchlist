from pydantic import BaseModel, ConfigDict
from typing import Optional
from datetime import datetime


# Watchlist schemas
class WatchlistBase(BaseModel):
    name: str
    description: Optional[str] = None
    expiry_enabled: bool = False
    expiry_date: Optional[datetime] = None


class WatchlistCreate(WatchlistBase):
    pass


class WatchlistUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None


class Watchlist(WatchlistBase):
    id: int
    created_at: datetime
    updated_at: datetime

    model_config = ConfigDict(from_attributes=True)
