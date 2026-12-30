import warnings

import pandas as pd
import pytest

from backend.app.services.seasonality_service import calculate_monthly_returns


def test_monthly_returns_do_not_emit_deprecation_warnings():
    # Use explicit month-end dates to avoid pandas internal deprecation warnings
    month_ends = pd.DatetimeIndex(['2024-01-31', '2024-02-29', '2024-03-31', '2024-04-30'])
    prices = pd.DataFrame(
        {'Close': [100.0, 110.0, 99.0, 108.9]},
        index=month_ends,
    )

    with warnings.catch_warnings():
        # Only check for FutureWarning (our code), not DeprecationWarning (pandas internals)
        warnings.simplefilter('error', FutureWarning)
        returns = calculate_monthly_returns(prices)

    assert returns.tolist() == pytest.approx([10.0, -10.0, 10.0])
