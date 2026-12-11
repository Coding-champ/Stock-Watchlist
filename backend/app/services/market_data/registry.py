from typing import Dict, Iterable

from backend.app.models import AssetType

from .contracts import MarketDataProvider


class ProviderRegistry:
    def __init__(self):
        self._providers: Dict[AssetType, MarketDataProvider] = {}

    def register(self, provider: MarketDataProvider) -> None:
        for asset_type in provider.asset_types:
            self._providers[AssetType(asset_type)] = provider

    def get(self, asset_type: AssetType) -> MarketDataProvider:
        try:
            return self._providers[asset_type]
        except KeyError as exc:
            raise LookupError(f"No market data provider registered for {asset_type.value}") from exc

    def all(self) -> Iterable[MarketDataProvider]:
        return tuple(self._providers.values())
