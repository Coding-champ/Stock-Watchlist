import pandas as pd
import pytest

from backend.app.core.exceptions import ProviderUnavailableError, ProviderTimeoutError
from backend.app.models import AssetType
from backend.app.services.market_data.contracts import (
    AssetCapabilities,
    OHLCVFrame,
    QuoteDTO,
)
from backend.app.services.market_data.orchestrator import MarketDataOrchestrator
from backend.app.services.market_data.registry import ProviderRegistry
from backend.app.services.market_data.resilience import (
    CircuitBreaker,
    CircuitState,
    ResilientCallExecutor,
)


class StubProvider:
    name = 'stub'
    asset_types = (AssetType.STOCK, AssetType.CRYPTO)
    capabilities = AssetCapabilities(
        prices=True,
        history=True,
        search=True,
        fundamentals=False,
        analyst=False,
    )

    def get_quote(self, symbol):
        return QuoteDTO(symbol=symbol, price=123.4)

    def get_history(self, symbol, period='1mo', interval='1d', start=None, end=None):
        return OHLCVFrame(symbol=symbol, frame=pd.DataFrame({'Close': [123.4]}))

    def search(self, query):
        return []


def test_routes_provider_by_asset_type_and_returns_normalized_history():
    registry = ProviderRegistry()
    provider = StubProvider()
    registry.register(provider)
    orchestrator = MarketDataOrchestrator(registry=registry)

    result = orchestrator.get_history('AAPL', AssetType.STOCK, period='1y')

    assert result.symbol == 'AAPL'
    assert result.frame.iloc[0]['Close'] == 123.4


def test_capability_check_rejects_fundamentals_for_crypto():
    registry = ProviderRegistry()
    registry.register(StubProvider())
    orchestrator = MarketDataOrchestrator(registry=registry)

    with pytest.raises(NotImplementedError):
        orchestrator.get_fundamentals('BTC-USD', AssetType.CRYPTO)


def test_retry_backoff_eventually_succeeds():
    attempts = {'count': 0}

    def operation():
        attempts['count'] += 1
        if attempts['count'] < 3:
            raise RuntimeError('temporary')
        return 'ok'

    executor = ResilientCallExecutor(retries=2, backoff_seconds=0.001)

    assert executor.call(operation) == 'ok'
    assert attempts['count'] == 3


def test_timeout_is_translated_and_recorded():
    import time

    executor = ResilientCallExecutor(timeout_seconds=0.01, retries=0)

    with pytest.raises(ProviderTimeoutError):
        executor.call(lambda: time.sleep(0.05))


def test_circuit_breaker_open_half_open_closed_states():
    breaker = CircuitBreaker(failure_threshold=2, recovery_seconds=0)
    breaker.record_failure()
    assert breaker.state == CircuitState.CLOSED
    breaker.record_failure()
    assert breaker.state == CircuitState.OPEN
    assert breaker.allow_request()
    assert breaker.state == CircuitState.HALF_OPEN
    breaker.record_success()
    assert breaker.state == CircuitState.CLOSED


def test_circuit_breaker_failures_while_open_do_not_extend_cooldown():
    import time

    breaker = CircuitBreaker(failure_threshold=1, recovery_seconds=0.15)
    breaker.record_failure()
    assert breaker.state == CircuitState.OPEN
    opened_at = breaker.opened_at

    # Späte Fehler bereits laufender Requests dürfen die Cooldown-Phase nicht verlängern.
    breaker.record_failure()
    assert breaker.opened_at == opened_at

    time.sleep(0.2)
    assert breaker.allow_request()
    assert breaker.state == CircuitState.HALF_OPEN


def test_circuit_breaker_half_open_allows_single_probe():
    breaker = CircuitBreaker(failure_threshold=1, recovery_seconds=0)
    breaker.record_failure()
    assert breaker.allow_request()  # Probe
    assert not breaker.allow_request()  # parallele Requests bleiben blockiert
    breaker.record_failure()
    assert breaker.state == CircuitState.OPEN


def test_executor_counts_one_failure_per_logical_call():
    breaker = CircuitBreaker(failure_threshold=2, recovery_seconds=30)
    executor = ResilientCallExecutor(retries=2, backoff_seconds=0.001, circuit_breaker=breaker)

    def failing():
        raise RuntimeError('provider down')

    with pytest.raises(ProviderUnavailableError):
        executor.call(failing)
    # Trotz 3 Versuchen zählt der logische Aufruf nur als ein Fehler.
    assert breaker.state == CircuitState.CLOSED
    assert breaker.failure_count == 1

    with pytest.raises(ProviderUnavailableError):
        executor.call(failing)
    assert breaker.state == CircuitState.OPEN


def test_executor_recovers_after_cooldown():
    import time

    breaker = CircuitBreaker(failure_threshold=1, recovery_seconds=0.05)
    executor = ResilientCallExecutor(retries=0, backoff_seconds=0.001, circuit_breaker=breaker)
    calls = {'count': 0}

    def failing():
        calls['count'] += 1
        raise RuntimeError('provider down')

    with pytest.raises(ProviderUnavailableError):
        executor.call(failing)
    with pytest.raises(ProviderUnavailableError):
        executor.call(failing)
    assert calls['count'] == 1  # zweiter Aufruf wurde vom offenen Breaker abgelehnt

    time.sleep(0.06)
    assert executor.call(lambda: 'ok') == 'ok'
    assert breaker.state == CircuitState.CLOSED
