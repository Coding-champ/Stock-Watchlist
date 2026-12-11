from types import SimpleNamespace

from backend.app.services.alert_service import AlertService
from backend.app.services.alerts.service import AlertService as ModularAlertService
from backend.app.services.calculated_metrics_service import (
    calculate_52week_distance,
    calculate_all_metrics,
)
from backend.app.services.index_service import IndexService


def test_calculated_metrics_compatibility_exports():
    result = calculate_52week_distance(100, 120, 80)

    assert result["distance_from_52w_high"] == -16.666666666666664
    assert callable(calculate_all_metrics)


def test_alert_service_compatibility_export():
    assert AlertService is ModularAlertService


def test_index_sector_breakdown_is_service_method():
    service = IndexService.__new__(IndexService)
    service.get_index_by_symbol = lambda _symbol: SimpleNamespace(id=1)

    stock_a = SimpleNamespace(sector="Technology", ticker_symbol="AAA", name="A")
    stock_b = SimpleNamespace(sector="Finance", ticker_symbol="BBB", name="B")
    constituents = [
        SimpleNamespace(stock=stock_a, weight=75),
        SimpleNamespace(stock=stock_b, weight=25),
    ]

    class ConstituentService:
        def get_active_constituents(self, _index_id):
            return constituents

    service.constituent_service = ConstituentService()
    result = service.get_sector_breakdown("^TEST")

    assert result["total_constituents"] == 2
    assert result["total_weight"] == 100
    assert [sector["sector"] for sector in result["sectors"]] == [
        "Technology",
        "Finance",
    ]
