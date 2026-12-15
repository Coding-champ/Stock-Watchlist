from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date



class StockPriceDataBase(BaseModel):
    """Base schema for historical stock price data"""
    date: date
    open: Optional[float] = None
    high: Optional[float] = None
    low: Optional[float] = None
    close: float
    volume: Optional[int] = None
    adjusted_close: Optional[float] = None
    dividends: Optional[float] = 0.0
    stock_splits: Optional[float] = None
    # Exchange and currency help trace the source of historical price rows
    exchange: Optional[str] = None
    currency: Optional[str] = None



class StockPriceData(StockPriceDataBase):
    """Historical stock price data response"""
    id: int
    stock_id: int
    created_at: datetime

    class Config:
        from_attributes = True



class HistoricalPriceRequest(BaseModel):
    """Request schema for loading historical prices"""
    period: str = "max"  # "1d", "5d", "1mo", "3mo", "6mo", "1y", "2y", "5y", "10y", "ytd", "max"
    interval: str = "1d"  # "1d", "1wk", "1mo"
    start_date: Optional[date] = None
    end_date: Optional[date] = None



class HistoricalPriceResponse(BaseModel):
    """Response schema for historical prices"""
    stock_id: int
    ticker_symbol: str
    count: int
    date_range: Dict[str, Optional[str]]  # {"start": "2020-01-01", "end": "2024-12-31"}
    data: List[StockPriceData]


# StockData schemas
class StockDataBase(BaseModel):
    current_price: Optional[float] = None
    pe_ratio: Optional[float] = None
    rsi: Optional[float] = None
    volatility: Optional[float] = None



class StockDataCreate(StockDataBase):
    stock_id: int



class StockData(StockDataBase):
    id: int
    stock_id: int
    timestamp: datetime

    class Config:
        from_attributes = True
