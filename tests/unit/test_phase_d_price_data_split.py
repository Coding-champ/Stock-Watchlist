"""Phase D: price_data split keeps the public facade and behavior."""

import pandas as pd
import pytest

from backend.app.services.yfinance import price_data
from backend.app.services.yfinance.price_data import (
    get_chart_data,
    get_historical_prices,
)
from backend.app.services.yfinance.price_indicators import compute_chart_indicators
from backend.app.services.yfinance.price_periods import (
    estimate_required_warmup_bars,
    extended_period_for_chart,
    period_for_days,
    period_to_days,
)
from backend.app.services.yfinance.price_serialization import build_chart_points


def _frame(rows=60):
    index = pd.bdate_range('2024-01-01', periods=rows)
    close = [100.0 + i for i in range(rows)]
    return pd.DataFrame(
        {
            'Open': close,
            'High': [c + 1 for c in close],
            'Low': [c - 1 for c in close],
            'Close': close,
            'Volume': [1000] * rows,
        },
        index=index,
    )


def test_facade_reexports_period_helpers():
    assert price_data._estimate_required_warmup_bars(['sma_50']) == 50
    assert price_data._period_to_days('1y') == 365
    assert price_data._period_for_days(30) == '1mo'
    assert estimate_required_warmup_bars(['rsi']) == 14
    assert period_to_days('6mo') == 180
    assert period_for_days(365) == '1y'


def test_extended_period_includes_warmup():
    extended = extended_period_for_chart('1y', '1d', ['sma_200'], include_volume=True)
    assert period_to_days(extended) >= 365


def test_compute_chart_indicators_sma_and_volume():
    hist = _frame()
    result = compute_chart_indicators(hist, ['sma_10'], include_volume=True)
    assert result is not None
    assert len(result['indicators']['sma_10']) == len(hist)
    assert len(result['indicators']['volumeMA10']) == len(hist)
    assert result['indicators']['sma_10'][-1] is not None


def test_build_chart_points_shape():
    hist = _frame(5)
    points = build_chart_points(hist, include_volume=True)
    assert len(points) == 5
    assert points[0]['close'] == 100.0
    assert points[0]['volume'] == 1000
    assert 'volumeMA10' in points[0]


def test_get_chart_data_with_mocked_history(monkeypatch):
    hist = _frame()

    class FakeResult:
        frame = hist

    def fake_get_history(*args, **kwargs):
        return FakeResult()

    monkeypatch.setattr(price_data, 'load_chart_history', lambda *a, **k: (hist, None))

    result = get_chart_data('TEST', period='1y', indicators=['sma_10'], include_volume=True)
    assert result is not None
    assert result['ticker'] == 'TEST'
    assert len(result['dates']) == len(hist)
    assert 'sma_10' in result['indicators']


def test_get_historical_prices_delegates_to_loader(monkeypatch):
    hist = _frame(3)
    monkeypatch.setattr(price_data, 'load_history_frame', lambda *a, **k: hist)
    result = get_historical_prices('TEST', period='5d')
    assert result is hist
