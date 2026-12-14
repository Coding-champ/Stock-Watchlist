"""Unit tests for ExtendedStockData normalization helpers in stock_service."""

from backend.app.services.stock_service import (
    build_extended_stock_data,
    coerce_float_safe,
    coerce_int_safe,
)


def test_coerce_int_safe_handles_valid_and_invalid_values():
    assert coerce_int_safe(42) == 42
    assert coerce_int_safe(42.9) == 42
    assert coerce_int_safe("1200") == 1200
    assert coerce_int_safe("1200.5") == 1200
    assert coerce_int_safe(0) == 0
    assert coerce_int_safe(None) is None
    assert coerce_int_safe("") is None
    assert coerce_int_safe("   ") is None
    assert coerce_int_safe("abc") is None
    assert coerce_int_safe(True) is None
    assert coerce_int_safe(float("nan")) is None
    assert coerce_int_safe(float("inf")) is None


def test_coerce_float_safe_handles_valid_and_invalid_values():
    assert coerce_float_safe(3.14) == 3.14
    assert coerce_float_safe("2.5") == 2.5
    assert coerce_float_safe(0) == 0.0
    assert coerce_float_safe(None) is None
    assert coerce_float_safe("") is None
    assert coerce_float_safe("not-a-number") is None
    assert coerce_float_safe(False) is None
    assert coerce_float_safe(float("nan")) is None
    assert coerce_float_safe(float("-inf")) is None


def test_build_extended_stock_data_none_and_empty():
    assert build_extended_stock_data(None) is None
    assert build_extended_stock_data({}) is None


def test_build_extended_stock_data_normalizes_flat_yfinance_keys():
    raw = {
        "business_summary": "Example Corp",
        "sharesShortPriorMonth": "1500000",
        "shortRatio": "2.75",
        "shortPercentFloat": 0.045,
        "bookValuePerShare": "18.4",
        "enterpriseValue": 5000000000,
        "volume": 100000,
        "averageVolume": "250000",
        "averageVolume10Days": "300000.0",
        "info_full": {"website": "https://example.com"},
        "irWebsite": "https://ir.example.com",
    }

    result = build_extended_stock_data(raw)
    assert result is not None
    assert result.business_summary == "Example Corp"
    assert result.risk_metrics.short_interest == 1500000
    assert result.risk_metrics.short_ratio == 2.75
    assert result.risk_metrics.short_percent == 0.045
    assert result.book_value == 18.4
    assert result.enterprise_value == 5000000000.0
    assert result.volume_data.volume == 100000
    assert result.volume_data.average_volume == 250000
    assert result.volume_data.average_volume_10days == 300000
    assert result.website == "https://ir.example.com"
    assert result.ir_website == "https://ir.example.com"


def test_build_extended_stock_data_preserves_existing_nested_risk_and_volume():
    raw = {
        "risk_metrics": {
            "short_interest": 999,
            "short_ratio": 1.2,
            "short_percent": 0.01,
        },
        "sharesShort": 5000,
        "shortRatio": 9.9,
        "shortPercentOfFloat": 0.25,
        "volume_data": {
            "volume": 1000,
            "averageVolume": 2000,
            "averageVolume10days": 3000,
        },
        "ten_day_average_volume": 9999,
        "book_value": 12.5,
        "website": "https://company.example",
    }

    result = build_extended_stock_data(raw)
    assert result is not None
    assert result.risk_metrics.short_interest == 999
    assert result.risk_metrics.short_ratio == 1.2
    assert result.risk_metrics.short_percent == 0.01
    assert result.volume_data.volume == 1000
    assert result.volume_data.average_volume == 2000
    assert result.volume_data.average_volume_10days == 3000
    assert result.book_value == 12.5
    assert result.website == "https://company.example"
    assert result.ir_website == "https://company.example"
