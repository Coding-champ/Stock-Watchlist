"""Loading of historical price frames via the market-data orchestrator."""

import logging
from typing import Optional, Tuple

import pandas as pd

from backend.app.models import AssetType
from backend.app.services.market_data.orchestrator import get_market_data_orchestrator
from backend.app.utils.time_series_utils import (
    calculate_period_cutoff_date as util_calc_cutoff,
)
from .price_periods import extended_period_for_chart

logger = logging.getLogger(__name__)

_market_data = get_market_data_orchestrator()


def load_history_frame(
    ticker_symbol: str,
    period: str = '1y',
    interval: str = '1d',
    start: Optional[str] = None,
    end: Optional[str] = None,
) -> Optional[pd.DataFrame]:
    """Load a raw history frame for a ticker, or None when empty/unavailable."""
    try:
        hist = _market_data.get_history(
            ticker_symbol,
            asset_type=AssetType.STOCK,
            period=period,
            interval=interval,
            start=start,
            end=end,
        ).frame
        if hist.empty:
            logger.warning('No historical data found for %s', ticker_symbol)
            return None
        return hist
    except Exception as e:
        logger.error('Error fetching historical prices for %s: %s', ticker_symbol, e)
        return None


def load_chart_history(
    ticker_symbol: str,
    period: str,
    interval: str,
    indicators,
    include_volume: bool,
    start: Optional[str] = None,
    end: Optional[str] = None,
) -> Tuple[Optional[pd.DataFrame], object]:
    """Load history for chart rendering, including indicator warmup bars.

    Returns (frame, cutoff_date). The cutoff marks the first visible bar;
    None means the whole frame is visible.
    """
    if start and end:
        hist = _market_data.get_history(
            ticker_symbol,
            asset_type=AssetType.STOCK,
            period='max',
            interval=interval,
            start=start,
            end=end,
        ).frame
        return hist, None

    extended_period = extended_period_for_chart(period, interval, indicators, include_volume)
    hist = _market_data.get_history(
        ticker_symbol,
        asset_type=AssetType.STOCK,
        period=extended_period,
        interval=interval,
    ).frame
    logger.debug(
        'extended_period=%s, interval=%s, indicators=%s',
        extended_period,
        interval,
        indicators,
    )

    if not hist.empty and extended_period != period:
        cutoff_date = util_calc_cutoff(hist.index[-1], period)
    else:
        cutoff_date = None
    return hist, cutoff_date
