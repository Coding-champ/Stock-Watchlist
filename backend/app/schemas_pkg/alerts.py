from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any, Literal, Union
from datetime import datetime, date


# Alert schemas
class AlertBase(BaseModel):
    alert_type: str  # 'price', 'pe_ratio', 'rsi', 'volatility', 'price_change_percent', 'ma_cross', 'volume_spike', 'earnings', 'composite'
    condition: str  # 'above', 'below', 'equals', 'cross_above', 'cross_below', 'before'
    threshold_value: Optional[float] = None
    timeframe_days: Optional[int] = None  # For percentage changes, earnings days before
    composite_conditions: Optional[Union[Dict[str, Any], List[Dict[str, Any]]]] = (
        None  # For composite alerts or options
    )
    is_active: bool = True
    expiry_date: Optional[datetime] = None
    notes: Optional[str] = None


class AlertCreate(BaseModel):
    stock_id: Optional[int] = None
    stock_symbol: Optional[str] = None
    alert_type: str
    condition: str
    threshold_value: Optional[float] = None
    threshold: Optional[float] = None  # Alternative field name
    timeframe_days: Optional[int] = None
    composite_conditions: Optional[Union[Dict[str, Any], List[Dict[str, Any]]]] = None
    is_active: bool = True
    expiry_date: Optional[datetime] = None
    notes: Optional[str] = None


class AlertUpdate(BaseModel):
    alert_type: Optional[str] = None
    condition: Optional[str] = None
    threshold_value: Optional[float] = None
    timeframe_days: Optional[int] = None
    composite_conditions: Optional[Union[Dict[str, Any], List[Dict[str, Any]]]] = None
    is_active: Optional[bool] = None
    expiry_date: Optional[datetime] = None
    notes: Optional[str] = None


class Alert(AlertBase):
    id: int
    stock_id: int
    last_triggered: Optional[datetime] = None
    trigger_count: int = 0
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True
