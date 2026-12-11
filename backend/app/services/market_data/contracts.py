from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from typing import Any, Dict, Iterable, Optional

import pandas as pd


@dataclass(frozen=True)
class AssetCapabilities:
    prices: bool = True
    history: bool = True
    search: bool = True
    fundamentals: bool = False
    analyst: bool = False
    dividends: bool = False


@dataclass
class OHLCVFrame:
    symbol: str
    frame: pd.DataFrame
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class QuoteDTO:
    symbol: str
    price: Optional[float] = None
    metadata: Dict[str, Any] = field(default_factory=dict)


@dataclass
class SearchResult:
    symbol: str
    name: Optional[str] = None
    exchange: Optional[str] = None
    metadata: Dict[str, Any] = field(default_factory=dict)


class MarketDataProvider(ABC):
    name: str
    asset_types: Iterable[Any]
    capabilities: AssetCapabilities

    @abstractmethod
    def get_quote(self, symbol: str) -> QuoteDTO:
        raise NotImplementedError

    @abstractmethod
    def get_history(
        self,
        symbol: str,
        period: str = "1mo",
        interval: str = "1d",
        start: Optional[str] = None,
        end: Optional[str] = None,
    ) -> OHLCVFrame:
        raise NotImplementedError

    @abstractmethod
    def search(self, query: str) -> list[SearchResult]:
        raise NotImplementedError

    def get_info(self, symbol: str) -> Dict[str, Any]:
        raise UnsupportedCapabilityError("info")

    def get_fundamentals(self, symbol: str) -> Dict[str, pd.DataFrame]:
        raise UnsupportedCapabilityError("fundamentals")

    def get_analyst_data(self, symbol: str) -> Dict[str, Any]:
        raise UnsupportedCapabilityError("analyst")

    def get_dividends_and_splits(self, symbol: str) -> Dict[str, pd.DataFrame]:
        raise UnsupportedCapabilityError("dividends")

    def get_earnings_dates(self, symbol: str) -> pd.DataFrame:
        raise UnsupportedCapabilityError("earnings")

    def get_fast_info(self, symbol: str) -> Dict[str, Any]:
        raise UnsupportedCapabilityError("fast_info")

    def get_institutional_holders(self, symbol: str) -> pd.DataFrame:
        raise UnsupportedCapabilityError("institutional_holders")

    def get_major_holders(self, symbol: str) -> pd.DataFrame:
        raise UnsupportedCapabilityError("major_holders")

    def get_calendar(self, symbol: str) -> Dict[str, Any]:
        raise UnsupportedCapabilityError("calendar")

    def resolve_isin(self, isin: str) -> Optional[str]:
        raise UnsupportedCapabilityError("isin")


class UnsupportedCapabilityError(NotImplementedError):
    def __init__(self, capability: str):
        super().__init__(f"Provider does not support the '{capability}' capability")
