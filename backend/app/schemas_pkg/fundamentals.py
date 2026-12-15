from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date



class StockFundamentalDataBase(BaseModel):
    """Base schema for quarterly fundamental data"""
    period: str  # e.g., "FY2025Q3"
    period_end_date: Optional[date] = None
    
    # Income Statement
    revenue: Optional[float] = None
    earnings: Optional[float] = None
    eps_basic: Optional[float] = None
    eps_diluted: Optional[float] = None
    shares_outstanding: Optional[float] = None
    operating_income: Optional[float] = None
    gross_profit: Optional[float] = None
    ebitda: Optional[float] = None
    
    # Balance Sheet
    total_assets: Optional[float] = None
    total_liabilities: Optional[float] = None
    shareholders_equity: Optional[float] = None
    total_debt: Optional[float] = None
    total_cash: Optional[float] = None
    
    # Cash Flow
    operating_cashflow: Optional[float] = None
    free_cashflow: Optional[float] = None
    
    # Ratios
    profit_margin: Optional[float] = None
    operating_margin: Optional[float] = None
    return_on_equity: Optional[float] = None
    return_on_assets: Optional[float] = None
    debt_to_equity: Optional[float] = None
    current_ratio: Optional[float] = None
    quick_ratio: Optional[float] = None



class StockFundamentalData(StockFundamentalDataBase):
    """Quarterly fundamental data response"""
    id: int
    stock_id: int
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True



class FundamentalDataResponse(BaseModel):
    """Response schema for fundamental data"""
    stock_id: int
    ticker_symbol: str
    count: int
    data: List[StockFundamentalData]
