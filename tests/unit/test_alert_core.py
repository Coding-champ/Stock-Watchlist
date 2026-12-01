import pytest

from backend.app.services.alert_core import check_indicator_alert

GT_ZERO = {"condition": "gt", "threshold": 0}


@pytest.mark.parametrize("alert_type, indicator_data, expected", [
    ("ma_cross", {"ma_short": 105, "ma_long": 100}, True),
    ("ma_cross", {"ma_short": 95, "ma_long": 100}, False),
    ("percent_from_sma", {"percent": 3.5}, True),
    ("trailing_stop", {"price": 90, "trailing_stop": 95}, False),
    ("earnings", {"earnings": 1}, True),
    ("volume_spike", {"volume_ratio": 2.0}, True),
    ("rsi", {"rsi": 55}, True),
    ("volatility", {"volatility": 0.3}, True),
])
def test_threshold_alerts(alert_type, indicator_data, expected):
    assert check_indicator_alert(indicator_data, alert_type, GT_ZERO) is expected


def test_missing_values_do_not_trigger():
    assert check_indicator_alert({"ma_short": None, "ma_long": 100}, "ma_cross", GT_ZERO) is False


@pytest.mark.parametrize("alert_type", ["macd_bullish_divergence", "macd_bearish_divergence"])
def test_divergence_flags(alert_type):
    assert check_indicator_alert({"divergence": True}, alert_type, {}) is True
    assert check_indicator_alert({"divergence": False}, alert_type, {}) is False


def test_composite_requires_all_sub_alerts():
    assert check_indicator_alert({"a": True, "b": True}, "composite", {}) is True
    assert check_indicator_alert({"a": True, "b": False}, "composite", {}) is False


def test_unknown_type_does_not_trigger():
    assert check_indicator_alert({}, "unknown", GT_ZERO) is False
