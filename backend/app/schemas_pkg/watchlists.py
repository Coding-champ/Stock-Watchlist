from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date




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

    class Config:
        from_attributes = True
