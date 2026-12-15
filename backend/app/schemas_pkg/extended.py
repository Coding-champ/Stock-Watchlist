from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date

from .stocks import Stock




# Stock with data (for detailed view)
# Extended Stock Data schemas
class FinancialRatios(BaseModel):
    pe_ratio: Optional[float] = None
    peg_ratio: Optional[float] = None
    price_to_book: Optional[float] = None
    price_to_sales: Optional[float] = None
    profit_margins: Optional[float] = None
    operating_margins: Optional[float] = None
    return_on_equity: Optional[float] = None
    return_on_assets: Optional[float] = None
    market_cap: Optional[float] = None
    enterprise_value: Optional[float] = None
    gross_margins: Optional[float] = None
    ebitda_margins: Optional[float] = None
    earnings_growth: Optional[float] = None
    earnings_quarterly_growth: Optional[float] = None
    revenue_growth: Optional[float] = None
    # Earnings per share (trailing / TTM). Exposed from yfinance under several keys.
    eps: Optional[float] = None



class CashflowData(BaseModel):
    operating_cashflow: Optional[float] = None
    free_cashflow: Optional[float] = None
    total_cash: Optional[float] = None
    total_debt: Optional[float] = None
    debt_to_equity: Optional[float] = None



class DividendInfo(BaseModel):
    dividend_rate: Optional[float] = None
    dividend_yield: Optional[float] = None
    payout_ratio: Optional[float] = None
    five_year_avg_dividend_yield: Optional[float] = None
    ex_dividend_date: Optional[int] = None
    last_dividend_value: Optional[float] = None
    last_dividend_date: Optional[int] = None



class PriceData(BaseModel):
    current_price: Optional[float] = None
    day_high: Optional[float] = None
    day_low: Optional[float] = None
    fifty_two_week_high: Optional[float] = None
    fifty_two_week_low: Optional[float] = None
    fifty_day_average: Optional[float] = None
    two_hundred_day_average: Optional[float] = None
    all_time_high: Optional[float] = None
    all_time_low: Optional[float] = None



class VolumeData(BaseModel):
    volume: Optional[int] = None
    average_volume: Optional[int] = None
    average_volume_10days: Optional[int] = None



class RiskMetrics(BaseModel):
    beta: Optional[float] = None
    volatility_30d: Optional[float] = None
    shares_outstanding: Optional[int] = None
    float_shares: Optional[int] = None
    short_interest: Optional[int] = None  # number of shares short
    short_ratio: Optional[float] = None   # days to cover
    short_percent: Optional[float] = None # percent of float shorted
    held_percent_insiders: Optional[float] = None
    held_percent_institutions: Optional[float] = None



# Schemas for additional yfinance data
class DividendHistory(BaseModel):
    date: str
    amount: float



class SplitHistory(BaseModel):
    date: str
    ratio: float



class EarningsDate(BaseModel):
    date: str
    eps_estimate: Optional[float] = None
    reported_eps: Optional[float] = None
    surprise: Optional[float] = None



class AnalystRecommendation(BaseModel):
    date: str
    firm: str
    to_grade: str
    from_grade: str
    action: str



class PriceTargets(BaseModel):
    current: Optional[float] = None
    low: Optional[float] = None
    high: Optional[float] = None
    mean: Optional[float] = None
    median: Optional[float] = None



class EarningsEstimate(BaseModel):
    avg: Optional[float] = None
    low: Optional[float] = None
    high: Optional[float] = None
    num_analysts: Optional[int] = None



class InstitutionalHolder(BaseModel):
    holder: str
    shares: int
    date_reported: str
    percent_out: float
    value: int



class MutualFundHolder(BaseModel):
    holder: str
    shares: int
    date_reported: str
    percent_out: float
    value: int



class HistoricalData(BaseModel):
    dividends: List[DividendHistory] = []
    splits: List[SplitHistory] = []



class CalendarData(BaseModel):
    earnings_dates: List[EarningsDate] = []
    calendar: Dict[str, Any] = {}



class EarningsBatchRequest(BaseModel):
    stock_ids: List[int] = Field(..., min_length=1)



class EarningsBatchItem(BaseModel):
    stock_id: int
    ticker_symbol: str
    name: str
    status: Literal["ok", "not_found", "error"]
    calendar: Optional[Dict[str, Any]] = None
    timezone: Optional[str] = None
    message: Optional[str] = None



class EarningsBatchResponse(BaseModel):
    results: List[EarningsBatchItem]
    requested_count: int
    ok_count: int
    failed_count: int



class AnalystData(BaseModel):
    recommendations: List[AnalystRecommendation] = []
    price_targets: Optional[PriceTargets] = None
    earnings_estimates: Dict[str, EarningsEstimate] = {}



class HoldersData(BaseModel):
    major_holders: Dict[str, str] = {}
    institutional_holders: List[InstitutionalHolder] = []
    mutualfund_holders: List[MutualFundHolder] = []



class ExtendedStockData(BaseModel):
    business_summary: Optional[str] = None
    financial_ratios: Optional[FinancialRatios] = None
    cashflow_data: Optional[CashflowData] = None
    dividend_info: Optional[DividendInfo] = None
    price_data: Optional[PriceData] = None
    volume_data: Optional[VolumeData] = None
    risk_metrics: Optional[RiskMetrics] = None
    book_value: Optional[float] = None
    enterprise_value: Optional[float] = None
    website: Optional[str] = None
    ir_website: Optional[str] = None
    historical_data: Optional[HistoricalData] = None
    calendar_data: Optional[CalendarData] = None
    analyst_data: Optional[AnalystData] = None
    holders_data: Optional[HoldersData] = None
    fiscal_year_data: Optional[Dict[str, Any]] = None



class StockWithExtendedData(Stock):
    extended_data: Optional[ExtendedStockData] = None

    class Config:
        from_attributes = True
