from datetime import date, datetime
from types import SimpleNamespace
from unittest.mock import Mock

import pandas as pd

from backend.app.services.fundamental_data_service import FundamentalDataService


def test_extracts_current_yfinance_revenue_and_ebitda_labels():
    period = pd.Timestamp("2026-09-30")
    income = pd.DataFrame(
        {period: [1000.0, 250.0, 120.0, 200.0]},
        index=["Operating Revenue", "Normalized EBITDA", "Net Income", "Gross Profit"],
    )
    service = FundamentalDataService(None)

    values = service._extract_fundamental_values(
        period,
        income,
        pd.DataFrame(),
        pd.DataFrame(),
    )

    assert values["revenue"] == 1000.0
    assert values["ebitda"] == 250.0


def test_updating_fundamental_record_preserves_values_missing_from_provider():
    record = SimpleNamespace(
        revenue=1000.0,
        ebitda=250.0,
        period_end_date=None,
        updated_at=None,
    )
    service = FundamentalDataService(None)

    service._update_fundamental_record(
        record,
        {"revenue": None, "ebitda": None},
        date(2026, 9, 30),
    )

    assert record.revenue == 1000.0
    assert record.ebitda == 250.0


def test_needs_refresh_when_latest_income_metrics_are_missing():
    latest = SimpleNamespace(
        updated_at=datetime.utcnow(),
        revenue=None,
        ebitda=None,
    )
    db = Mock()
    db.query.return_value.filter.return_value.order_by.return_value.first.return_value = latest

    assert FundamentalDataService(db).needs_refresh(stock_id=1) is True
