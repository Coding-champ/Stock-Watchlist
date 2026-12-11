"""Fundamental alert evaluators."""

from typing import Any, Dict

from backend.app.services.alert_core import evaluate_condition


def check_pe_ratio_alert(alert: Any, cached_data: Dict[str, Any]) -> bool:
    extended = cached_data.get("extended_data") or {}
    ratios = extended.get("financial_ratios") or {}
    pe_ratio = ratios.get("pe_ratio")
    return pe_ratio is not None and evaluate_condition(
        float(pe_ratio), alert.condition, float(alert.threshold_value)
    )


def check_earnings_alert(alert: Any, cached_data: Dict[str, Any]) -> bool:
    extended = cached_data.get("extended_data") or {}
    earnings = extended.get("earnings")
    if earnings is None:
        return False
    return evaluate_condition(
        float(earnings), alert.condition, float(alert.threshold_value)
    )
