"""Price and volume alert evaluators."""

from typing import Any, Dict

from backend.app.services.alert_core import evaluate_condition


def check_price_alert(alert: Any, cached_data: Dict[str, Any]) -> bool:
    fast_data = cached_data.get("fast_data") or {}
    price_data = fast_data.get("price_data") or {}
    price = price_data.get("current_price")
    return price is not None and evaluate_condition(
        float(price), alert.condition, float(alert.threshold_value)
    )


def check_price_change_percent_alert(alert: Any, cached_data: Dict[str, Any]) -> bool:
    frame = (cached_data.get("fast_data") or {}).get("history")
    if frame is None or len(frame) < 2 or "Close" not in frame.columns:
        return False
    closes = frame["Close"].dropna()
    if len(closes) < 2 or not closes.iloc[-2]:
        return False
    change_percent = (float(closes.iloc[-1]) / float(closes.iloc[-2]) - 1.0) * 100.0
    return evaluate_condition(
        change_percent, alert.condition, float(alert.threshold_value)
    )


def check_volume_spike_alert(alert: Any, cached_data: Dict[str, Any]) -> bool:
    frame = (cached_data.get("fast_data") or {}).get("history")
    if frame is None or "Volume" not in frame.columns:
        volume_data = (cached_data.get("fast_data") or {}).get("volume_data") or {}
        current = volume_data.get("volume")
        average = volume_data.get("average_volume")
    else:
        volumes = frame["Volume"].dropna()
        if len(volumes) < 2:
            return False
        current = float(volumes.iloc[-1])
        options = alert.composite_conditions if isinstance(alert.composite_conditions, dict) else {}
        baseline = int(options.get("baseline_days", 20))
        baseline_values = volumes.iloc[max(0, len(volumes) - baseline - 1):-1]
        if options.get("use_zscore") and len(baseline_values) > 1:
            mean = float(baseline_values.mean())
            std = float(baseline_values.std())
            if std == 0:
                return False
            score = (current - mean) / std
            return evaluate_condition(score, alert.condition, float(alert.threshold_value))
        average = float(volumes.iloc[max(0, len(volumes) - 20):-1].mean())

    if current is None or average in (None, 0):
        return False
    return evaluate_condition(
        float(current) / float(average),
        alert.condition,
        float(alert.threshold_value),
    )
