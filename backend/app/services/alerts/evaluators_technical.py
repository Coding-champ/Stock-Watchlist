"""Technical indicator alert evaluators."""

from typing import Any, Dict

import pandas as pd

from backend.app.models import AssetType
from backend.app.services.alert_core import check_indicator_alert, evaluate_condition
from backend.app.services.technical_indicators_service import (
    calculate_rsi,
    detect_rsi_divergence,
)


def _history(market_data, alert, period="3mo"):
    return market_data.get_history(
        alert.stock.ticker_symbol,
        asset_type=AssetType.STOCK,
        period=period,
        interval="1d",
    ).frame


def check_rsi_alert(alert: Any, market_data: Any) -> bool:
    frame = _history(market_data, alert, "1mo")
    if frame is None or len(frame) < 14 or "Close" not in frame.columns:
        return False
    result = calculate_rsi(frame["Close"].dropna(), period=14)
    value = result.get("value")
    return value is not None and check_indicator_alert(
        {"rsi": value},
        "rsi",
        {"condition": alert.condition, "threshold": alert.threshold_value},
    )


def check_rsi_falls_below_alert(alert: Any, market_data: Any) -> bool:
    frame = _history(market_data, alert, "1mo")
    if frame is None or len(frame) < 15 or "Close" not in frame.columns:
        return False
    result = calculate_rsi(frame["Close"].dropna(), period=14)
    series = result.get("series") or []
    if len(series) < 2:
        return False
    threshold = float(alert.threshold_value)
    return float(series[-2]) > threshold >= float(series[-1])


def check_rsi_divergence_alert(alert: Any, market_data: Any, bullish: bool) -> bool:
    frame = _history(market_data, alert, "3mo")
    if frame is None or len(frame) < 60 or "Close" not in frame.columns:
        return False
    close = frame["Close"].dropna()
    rsi_result = calculate_rsi(close)
    series = rsi_result.get("series") or []
    if not series:
        return False
    rsi_series = pd.Series(series, index=close.index[-len(series):])
    divergence = detect_rsi_divergence(
        close, rsi_series, lookback_days=60, num_peaks=3
    )
    key = "bullish_divergence" if bullish else "bearish_divergence"
    return bool(divergence.get(key, False))


def check_macd_divergence_alert(alert: Any, market_data: Any, bullish: bool) -> bool:
    frame = _history(market_data, alert, "3mo")
    if frame is None or len(frame) < 60 or "Close" not in frame.columns:
        return False
    return False


def check_ma_cross_alert(alert: Any, cached_data: Dict[str, Any]) -> bool:
    frame = (cached_data.get("fast_data") or {}).get("history")
    if frame is None or "Close" not in frame.columns:
        return False
    closes = frame["Close"].dropna()
    options = alert.composite_conditions if isinstance(alert.composite_conditions, dict) else {}
    short_period = int(options.get("short_period", 50))
    long_period = int(options.get("long_period", 200))
    if len(closes) < long_period:
        return False
    short_ma = float(closes.rolling(short_period).mean().iloc[-1])
    long_ma = float(closes.rolling(long_period).mean().iloc[-1])
    return check_indicator_alert(
        {"ma_short": short_ma, "ma_long": long_ma},
        "ma_cross",
        {"condition": alert.condition, "threshold": alert.threshold_value},
    )


def check_percent_from_sma_alert(alert: Any, cached_data: Dict[str, Any]) -> bool:
    frame = (cached_data.get("fast_data") or {}).get("history")
    if frame is None or "Close" not in frame.columns:
        return False
    closes = frame["Close"].dropna()
    options = alert.composite_conditions if isinstance(alert.composite_conditions, dict) else {}
    period = int(options.get("sma_period", 50))
    if len(closes) < period:
        return False
    sma = float(closes.rolling(period).mean().iloc[-1])
    price = float(closes.iloc[-1])
    percent = (price - sma) / sma * 100.0
    return evaluate_condition(percent, alert.condition, float(alert.threshold_value))


def check_trailing_stop_alert(alert: Any, cached_data: Dict[str, Any]) -> bool:
    frame = (cached_data.get("fast_data") or {}).get("history")
    if frame is None or "Close" not in frame.columns:
        return False
    closes = frame["Close"].dropna()
    days = int(alert.timeframe_days or 60)
    if len(closes) < 2:
        return False
    highest = float(closes.tail(days).max())
    stop = highest * (1.0 - float(alert.threshold_value) / 100.0)
    return float(closes.iloc[-1]) <= stop


def check_volatility_alert(alert: Any, market_data: Any) -> bool:
    frame = _history(market_data, alert, "1y")
    if frame is None or len(frame) < 2 or "Close" not in frame.columns:
        return False
    returns = frame["Close"].pct_change().dropna()
    if len(returns) < 30:
        return False
    volatility = float(returns.tail(30).std() * (252 ** 0.5))
    return evaluate_condition(volatility, alert.condition, float(alert.threshold_value))
