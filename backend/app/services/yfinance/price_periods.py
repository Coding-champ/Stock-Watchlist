"""Period and warmup helpers for chart data loading."""

import re
from typing import List, Optional

from .client import _get_extended_period
from backend.app.utils.time_series_utils import (
    estimate_required_warmup_bars as util_warmup_bars,
)

_FIXED_WARMUP_BARS = {
    'rsi': 14,
    'macd': 35,  # 26-period slow EMA + 9-period signal line
    'atr': 14,
    'atr_14': 14,
    'ichimoku': 52,
}

_BARS_PER_DAY = {
    '1m': 390,
    '5m': 78,
    '15m': 26,
    '30m': 13,
    '60m': 6,
    '1h': 6,
    '1d': 1,
    '1wk': 1.0 / 5.0,
    '1mo': 1.0 / 21.0,
}


def estimate_required_warmup_bars(indicators: Optional[List[str]]) -> int:
    """Number of bars needed before the first visible bar so all indicators have values."""
    required = 0
    for indicator in indicators or []:
        name = indicator.lower() if isinstance(indicator, str) else ''
        if name in _FIXED_WARMUP_BARS:
            bars = _FIXED_WARMUP_BARS[name]
        elif name.startswith(('sma', 'ema')):
            match = re.search(r'(\d+)', name)
            bars = int(match.group(1)) if match else 50
        elif 'bollinger' in name:
            bars = 20
        elif 'stoch' in name:
            bars = 14
        else:
            bars = 0
        required = max(required, bars)
    return required


def period_to_days(period: str) -> int:
    """Approximate number of days for a period string."""
    map_days = {
        '1d': 1,
        '5d': 5,
        '1mo': 30,
        '2mo': 60,
        '3mo': 90,
        '6mo': 180,
        '1y': 365,
        '2y': 730,
        '3y': 1095,
        '5y': 1825,
        '10y': 3650,
        'ytd': 365,
        'max': 3650,
    }
    return map_days.get(period, 365)


def period_for_days(days: int) -> str:
    """Return an appropriate yfinance period string approximating the given days."""
    if days <= 5:
        return '5d'
    if days <= 30:
        return '1mo'
    if days <= 90:
        return '3mo'
    if days <= 180:
        return '6mo'
    if days <= 365:
        return '1y'
    if days <= 730:
        return '2y'
    if days <= 1095:
        return '3y'
    if days <= 1825:
        return '5y'
    if days <= 3650:
        return '10y'
    return 'max'


def extended_period_for_chart(
    period: str,
    interval: str,
    indicators: Optional[List[str]],
    include_volume: bool,
) -> str:
    """Period to load so indicator warmup bars are available before the visible range."""
    warmup_bars = None
    if indicators:
        warmup_bars = util_warmup_bars(indicators)

    if include_volume:
        warmup_bars = max(warmup_bars or 0, 20)

    if warmup_bars is None:
        return _get_extended_period(period)

    display_days = period_to_days(period)
    bars_per_day = _BARS_PER_DAY.get(interval, 1)
    display_bars = max(1, int(display_days * bars_per_day))
    safety_margin_bars = max(10, int(0.05 * (display_bars + warmup_bars))) if warmup_bars else 10
    total_bars_needed = display_bars + (warmup_bars or 0) + safety_margin_bars

    effective_bars_per_day = bars_per_day if bars_per_day >= 0.05 else 0.05
    weekend_holiday_factor = 1.15
    required_days = int((total_bars_needed / effective_bars_per_day) * weekend_holiday_factor) + 1

    total_days = max(required_days, display_days)
    return period_for_days(total_days)
