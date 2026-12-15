from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date




class ScreenerResultItem(BaseModel):
    id: int
    ticker_symbol: str
    name: Optional[str] = None
    country: Optional[str] = None
    sector: Optional[str] = None
    industry: Optional[str] = None
    e_beta: Optional[float] = None
    lf_profit_margin: Optional[float] = None
    lf_return_on_equity: Optional[float] = None
    lf_current_ratio: Optional[float] = None
    e_market_cap: Optional[float] = None
    e_pe_ratio: Optional[float] = None
    e_price_to_sales: Optional[float] = None
    e_earnings_growth: Optional[float] = None
    e_revenue_growth: Optional[float] = None
    ti_rsi: Optional[float] = None
    ti_stoch_k: Optional[float] = None



class ScreenerRunResponse(BaseModel):
    total: int
    page: int
    page_size: int
    results: List[ScreenerResultItem]
    sort: str
    order: str



class ScreenerFiltersResponse(BaseModel):
    countries: List[str] = []
    sectors: List[str] = []
    industries: List[str] = []
    observation_reasons: List[str] = []
