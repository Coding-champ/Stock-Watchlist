from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date


class IndexLatestPrice(BaseModel):
    """Latest price payload returned by IndexService.get_index_latest_price."""
    ticker_symbol: Optional[str] = None
    date: Optional[str] = None
    open: Optional[float] = None
    high: Optional[float] = None
    low: Optional[float] = None
    close: Optional[float] = None
    volume: Optional[int] = None
    currency: Optional[str] = None



class IndexSummary(BaseModel):
    """Index list/detail payload returned by /indices endpoints."""
    id: int
    ticker_symbol: str
    name: str
    region: Optional[str] = None
    index_type: Optional[str] = None
    calculation_method: Optional[str] = None
    benchmark_index: Optional[str] = None
    description: Optional[str] = None
    latest_price: Optional[Union[float, IndexLatestPrice]] = None
    constituent_count: Optional[int] = None



class IndexConstituentItem(BaseModel):
    stock_id: int
    ticker_symbol: str
    name: Optional[str] = None
    sector: Optional[str] = None
    weight: Optional[float] = None
    status: str
    date_added: Optional[str] = None
    date_removed: Optional[str] = None



class IndexConstituentsResponse(BaseModel):
    index: str
    count: int
    constituents: List[IndexConstituentItem]
