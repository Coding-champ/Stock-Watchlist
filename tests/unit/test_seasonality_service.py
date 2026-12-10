import warnings

import pandas as pd
import pytest

from backend.app.services.seasonality_service import calculate_monthly_returns


def test_monthly_returns_do_not_emit_deprecation_warnings():
    month_ends = pd.date_range("2024-01-31", periods=4, freq=pd.offsets.MonthEnd())
    prices = pd.DataFrame(
        {"Close": [100.0, 110.0, 99.0, 108.9]},
        index=month_ends,
    )

    with warnings.catch_warnings():
        warnings.simplefilter("error", FutureWarning)
        returns = calculate_monthly_returns(prices)

    assert returns.tolist() == pytest.approx([10.0, -10.0, 10.0])
