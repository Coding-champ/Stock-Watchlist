"""Price data facade.

Implementation lives in price_periods (period/warmup), price_loading
(history frames), price_indicators (indicators/events), price_serialization
(payloads) and price_fast_data (fast/extended snapshots). This module keeps
the historical import paths working.
"""

import logging
from typing import Any, Dict, List, Optional

import pandas as pd

from .price_fast_data import get_extended_stock_data, get_fast_stock_data
from .price_indicators import (
    apply_visible_cutoff,
    collect_chart_events,
    compute_chart_indicators,
)
from .price_loading import load_chart_history, load_history_frame
from .price_periods import (
    estimate_required_warmup_bars as _estimate_required_warmup_bars,
)
from .price_periods import (
    period_for_days as _period_for_days,
)
from .price_periods import (
    period_to_days as _period_to_days,
)
from .price_serialization import (
    build_chart_payload,
    build_chart_points,
    build_intraday_payload,
)

logger = logging.getLogger(__name__)


def get_historical_prices(ticker_symbol: str, period: str = '1y') -> Optional[pd.DataFrame]:
    """
    Get historical price data for a stock.

    Args:
        ticker_symbol: Stock ticker symbol
        period: Time period (1d, 5d, 1mo, 3mo, 6mo, 1y, 2y, 5y, 10y, ytd, max)

    Returns:
        DataFrame with historical price data or None
    """
    return load_history_frame(ticker_symbol, period=period)


def get_chart_data(
    ticker_symbol: str,
    period: str = '1y',
    interval: str = '1d',
    indicators: List[str] = None,
    start: Optional[str] = None,
    end: Optional[str] = None,
    include_dividends: bool = False,
    include_volume: bool = True,
    include_earnings: bool = False,
) -> Optional[Dict[str, Any]]:
    """
    Get comprehensive chart data including price history and technical indicators.

    Args:
        ticker_symbol: Stock ticker symbol
        period: Time period for data (display period)
        interval: Data interval
        indicators: List of technical indicators to calculate
        start: Start date (overrides period)
        end: End date (overrides period)
        include_dividends: Whether to include dividend data
        include_volume: Whether to include volume data
        include_earnings: Whether to include earnings events data

    Returns:
        Dictionary with chart data or None
    """
    try:
        hist, cutoff_date = load_chart_history(
            ticker_symbol,
            period=period,
            interval=interval,
            indicators=indicators,
            include_volume=include_volume,
            start=start,
            end=end,
        )

        if hist is None or hist.empty:
            logger.warning('No chart data found for %s', ticker_symbol)
            return None

        indicators_result = compute_chart_indicators(hist, indicators, include_volume)
        hist = apply_visible_cutoff(hist, cutoff_date, indicators, include_volume)
        chart_data = build_chart_points(hist, include_volume)

        events = None
        if include_dividends or include_earnings:
            dates = [item['date'] for item in chart_data]
            events = collect_chart_events(
                ticker_symbol,
                dates,
                hist,
                include_dividends=include_dividends,
                include_earnings=include_earnings,
            )

        return build_chart_payload(
            ticker_symbol,
            period,
            interval,
            hist,
            chart_data,
            indicators_result,
            cutoff_date,
            events=events,
        )

    except Exception as e:
        logger.error('Error fetching chart data for %s: %s', ticker_symbol, e)
        return None


def get_intraday_chart_data(ticker_symbol: str, days: int = 1) -> Optional[Dict[str, Any]]:
    """
    Get intraday chart data for a stock.

    Args:
        ticker_symbol: Stock ticker symbol
        days: Number of days of intraday data (1, 2, 5, 15, 30, 60, 90)

    Returns:
        Dictionary with intraday chart data or None
    """
    try:
        hist = load_history_frame(
            ticker_symbol,
            period=f'{days}d',
            interval=_intraday_interval_for_days(days),
        )
        if hist is None or hist.empty:
            logger.warning('No intraday data found for %s', ticker_symbol)
            return None
        return build_intraday_payload(ticker_symbol, days, hist)
    except Exception as e:
        logger.error('Error fetching intraday chart data for %s: %s', ticker_symbol, e)
        return None


def _intraday_interval_for_days(days: int) -> str:
    if days <= 1:
        return '1m'
    if days <= 2:
        return '2m'
    if days <= 5:
        return '5m'
    if days <= 15:
        return '15m'
    if days <= 30:
        return '30m'
    if days <= 60:
        return '60m'
    return '90m'


__all__ = [
    '_estimate_required_warmup_bars',
    '_period_to_days',
    '_period_for_days',
    'get_fast_stock_data',
    'get_extended_stock_data',
    'get_historical_prices',
    'get_chart_data',
    'get_intraday_chart_data',
]
