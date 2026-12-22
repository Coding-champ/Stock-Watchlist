from __future__ import annotations

from typing import Any, Dict

from backend.app.models import AssetType

from backend.app.config import settings

from .contracts import MarketDataProvider, OHLCVFrame, QuoteDTO, SearchResult
from .registry import ProviderRegistry
from .resilience import CircuitBreaker, ResilientCallExecutor
from .providers.yfinance_provider import YFinanceProvider


class MarketDataOrchestrator:
    def __init__(
        self,
        registry: ProviderRegistry | None = None,
        executor: ResilientCallExecutor | None = None,
    ):
        self.registry = registry or ProviderRegistry()
        if not registry:
            self.registry.register(YFinanceProvider())
        self.executor = executor or ResilientCallExecutor(
            timeout_seconds=settings.provider_timeout_seconds,
            circuit_breaker=CircuitBreaker(
                failure_threshold=settings.provider_circuit_failure_threshold,
                recovery_seconds=settings.provider_circuit_recovery_seconds,
            ),
        )

    def provider_for(self, asset_type: AssetType) -> MarketDataProvider:
        return self.registry.get(asset_type)

    def get_quote(self, symbol: str, asset_type: AssetType = AssetType.STOCK) -> QuoteDTO:
        provider = self.provider_for(asset_type)
        return self.executor.call(lambda: provider.get_quote(symbol))

    def get_history(
        self,
        symbol: str,
        asset_type: AssetType = AssetType.STOCK,
        period: str = '1mo',
        interval: str = '1d',
        start: str | None = None,
        end: str | None = None,
    ) -> OHLCVFrame:
        provider = self.provider_for(asset_type)
        return self.executor.call(
            lambda: provider.get_history(
                symbol,
                period,
                interval,
                start=start,
                end=end,
            )
        )

    def search(self, query: str, asset_type: AssetType = AssetType.STOCK) -> list[SearchResult]:
        provider = self.provider_for(asset_type)
        if not provider.capabilities.search:
            raise NotImplementedError(f'{provider.name} does not support search')
        return self.executor.call(lambda: provider.search(query))

    def get_info(self, symbol: str, asset_type: AssetType = AssetType.STOCK) -> Dict[str, Any]:
        provider = self.provider_for(asset_type)
        if not provider.capabilities.prices:
            raise NotImplementedError(f'{provider.name} does not support prices')
        return self.executor.call(lambda: provider.get_info(symbol))

    def get_fundamentals(
        self, symbol: str, asset_type: AssetType = AssetType.STOCK
    ) -> Dict[str, Any]:
        provider = self.provider_for(asset_type)
        if not provider.capabilities.fundamentals:
            raise NotImplementedError(f'{provider.name} does not support fundamentals')
        return self.executor.call(lambda: provider.get_fundamentals(symbol))

    def get_analyst_data(
        self, symbol: str, asset_type: AssetType = AssetType.STOCK
    ) -> Dict[str, Any]:
        provider = self.provider_for(asset_type)
        if not provider.capabilities.analyst:
            raise NotImplementedError(f'{provider.name} does not support analyst data')
        return self.executor.call(lambda: provider.get_analyst_data(symbol))

    def get_earnings_dates(self, symbol: str, asset_type: AssetType = AssetType.STOCK):
        provider = self.provider_for(asset_type)
        return self.executor.call(lambda: provider.get_earnings_dates(symbol))

    def get_fast_info(self, symbol: str, asset_type: AssetType = AssetType.STOCK) -> Dict[str, Any]:
        provider = self.provider_for(asset_type)
        return self.executor.call(lambda: provider.get_fast_info(symbol))

    def get_institutional_holders(self, symbol: str, asset_type: AssetType = AssetType.STOCK):
        provider = self.provider_for(asset_type)
        return self.executor.call(lambda: provider.get_institutional_holders(symbol))

    def get_dividends_and_splits(
        self, symbol: str, asset_type: AssetType = AssetType.STOCK
    ) -> Dict[str, Any]:
        provider = self.provider_for(asset_type)
        return self.executor.call(lambda: provider.get_dividends_and_splits(symbol))

    def get_major_holders(self, symbol: str, asset_type: AssetType = AssetType.STOCK):
        provider = self.provider_for(asset_type)
        return self.executor.call(lambda: provider.get_major_holders(symbol))

    def get_calendar(self, symbol: str, asset_type: AssetType = AssetType.STOCK) -> Dict[str, Any]:
        provider = self.provider_for(asset_type)
        return self.executor.call(lambda: provider.get_calendar(symbol))

    def resolve_isin(self, isin: str, asset_type: AssetType = AssetType.STOCK) -> str | None:
        provider = self.provider_for(asset_type)
        return self.executor.call(lambda: provider.resolve_isin(isin))


_default_orchestrator: MarketDataOrchestrator | None = None


def get_market_data_orchestrator() -> MarketDataOrchestrator:
    global _default_orchestrator
    if _default_orchestrator is None:
        _default_orchestrator = MarketDataOrchestrator()
    return _default_orchestrator
