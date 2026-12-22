from types import SimpleNamespace

from backend.app.services.alert_service import AlertService
from backend.app.services.alerts.service import AlertService as ModularAlertService
from backend.app.services.calculated_metrics_service import (
    calculate_52week_distance,
    calculate_all_metrics,
)
from backend.app.services.index_service import IndexService
from backend.app.services.alerts.batch_loader import BatchAlertDataLoader
from backend.app.services.alerts.evaluators_price import (
    check_price_alert,
    check_volume_spike_alert,
)
from backend.app.services.alerts.evaluators_technical import (
    check_percent_from_sma_alert,
)
from backend.app.services.calculated_metrics.technical import calculate_52week_distance
import pandas as pd
from types import SimpleNamespace


def test_calculated_metrics_compatibility_exports():
    result = calculate_52week_distance(100, 120, 80)

    assert result['distance_from_52w_high'] == -16.666666666666664
    assert callable(calculate_all_metrics)


def test_alert_service_compatibility_export():
    assert AlertService is ModularAlertService


def test_index_sector_breakdown_is_service_method():
    service = IndexService.__new__(IndexService)
    service.get_index_by_symbol = lambda _symbol: SimpleNamespace(id=1)

    stock_a = SimpleNamespace(sector='Technology', ticker_symbol='AAA', name='A')
    stock_b = SimpleNamespace(sector='Finance', ticker_symbol='BBB', name='B')
    constituents = [
        SimpleNamespace(stock=stock_a, weight=75),
        SimpleNamespace(stock=stock_b, weight=25),
    ]

    class ConstituentService:
        def get_active_constituents(self, _index_id):
            return constituents

    service.constituent_service = ConstituentService()
    result = service.get_sector_breakdown('^TEST')

    assert result['total_constituents'] == 2
    assert result['total_weight'] == 100
    assert [sector['sector'] for sector in result['sectors']] == [
        'Technology',
        'Finance',
    ]


def test_calculated_metrics_technical_module_is_real_export():
    assert callable(calculate_52week_distance)
    result = calculate_52week_distance(100, 120, 80)
    assert result['position_in_52w_range'] == 50.0


def test_price_evaluator_uses_cached_context():
    alert = SimpleNamespace(condition='above', threshold_value=90)
    cached = {
        'fast_data': {
            'price_data': {'current_price': 95},
        }
    }
    assert check_price_alert(alert, cached) is True


def test_volume_spike_evaluator_detects_ratio():
    alert = SimpleNamespace(
        condition='above',
        threshold_value=1.5,
        composite_conditions={'baseline_days': 3, 'use_zscore': False},
    )
    frame = pd.DataFrame(
        {
            'Volume': [100, 100, 100, 300],
        }
    )
    cached = {'fast_data': {'history': frame}}
    assert check_volume_spike_alert(alert, cached) is True


def test_percent_from_sma_evaluator():
    alert = SimpleNamespace(
        condition='above',
        threshold_value=10,
        composite_conditions={'sma_period': 3},
    )
    frame = pd.DataFrame({'Close': [100, 110, 120, 140]})
    cached = {'fast_data': {'history': frame}}
    assert check_percent_from_sma_alert(alert, cached) is True


def test_batch_loader_uses_orchestrator_methods():
    class FakeHistory:
        frame = pd.DataFrame(
            {
                'Close': [98, 100],
                'Volume': [100, 120],
            }
        )

    class FakeMarketData:
        def get_quote(self, symbol, asset_type):
            return SimpleNamespace(price=100)

        def get_history(self, symbol, asset_type, period, interval):
            return FakeHistory()

        def get_fundamentals(self, symbol, asset_type):
            return {'pe_ratio': 20}

    alert = SimpleNamespace(
        alert_type='price',
        stock=SimpleNamespace(ticker_symbol='TEST'),
    )
    result = BatchAlertDataLoader(FakeMarketData()).load([alert])

    assert 'TEST' in result
    assert result['TEST']['fast_data']['price_data']['current_price'] == 100
