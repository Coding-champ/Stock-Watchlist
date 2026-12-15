from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date




class LegacyPriceHistoryPoint(BaseModel):
    date: str
    open: Optional[float] = None
    high: Optional[float] = None
    low: Optional[float] = None
    close: Optional[float] = None
    volume: Optional[int] = None
    dividends: Optional[float] = None
    stock_splits: Optional[float] = None



class LegacyPriceHistoryResponse(BaseModel):
    stock_id: int
    ticker_symbol: str
    count: int
    date_range: Dict[str, Optional[str]]
    data: List[LegacyPriceHistoryPoint]



class LegacyFundamentalQuarter(BaseModel):
    period: str
    period_end_date: Optional[str] = None
    revenue: Optional[float] = None
    earnings: Optional[float] = None
    eps_basic: Optional[float] = None
    eps_diluted: Optional[float] = None
    operating_income: Optional[float] = None
    gross_profit: Optional[float] = None
    ebitda: Optional[float] = None
    total_assets: Optional[float] = None
    total_liabilities: Optional[float] = None
    shareholders_equity: Optional[float] = None
    operating_cashflow: Optional[float] = None
    free_cashflow: Optional[float] = None
    profit_margin: Optional[float] = None
    operating_margin: Optional[float] = None
    return_on_equity: Optional[float] = None
    return_on_assets: Optional[float] = None
    debt_to_equity: Optional[float] = None
    current_ratio: Optional[float] = None
    quick_ratio: Optional[float] = None



class LegacyFundamentalsResponse(BaseModel):
    stock_id: int
    ticker_symbol: str
    count: int
    quarters: List[LegacyFundamentalQuarter]



class RefreshResultResponse(BaseModel):
    success: bool
    stock_id: int
    ticker_symbol: str
    records_saved: Optional[int] = None
    records_updated: Optional[int] = None
    quarters_saved: Optional[int] = None
    period: Optional[str] = None
    date_range: Optional[Dict[str, Any]] = None
    message: Optional[str] = None



class VolumeProfilePeriod(BaseModel):
    start: Optional[str] = None
    end: Optional[str] = None
    days: Optional[int] = None
    actual_days: Optional[int] = None



class VolumeProfileValueArea(BaseModel):
    high: float
    low: float
    volume: Optional[float] = None
    volume_percent: Optional[float] = None



class VolumeProfilePriceRange(BaseModel):
    min: float
    max: float
    range: float



class VolumeProfileResponse(BaseModel):
    stock_id: int
    ticker_symbol: str
    price_levels: List[float] = []
    volumes: List[float] = []
    poc: Optional[float] = None
    poc_volume: Optional[float] = None
    value_area: Optional[VolumeProfileValueArea] = None
    hvn_levels: List[float] = []
    lvn_levels: List[float] = []
    total_volume: Optional[float] = None
    price_range: Optional[VolumeProfilePriceRange] = None
    num_bins: Optional[int] = None
    bin_size: Optional[float] = None
    period: Optional[VolumeProfilePeriod] = None



class VolumeProfileSummaryResponse(BaseModel):
    stock_id: int
    ticker_symbol: str
    poc: Optional[float] = None
    value_area_high: Optional[float] = None
    value_area_low: Optional[float] = None
    period: Optional[VolumeProfilePeriod] = None
