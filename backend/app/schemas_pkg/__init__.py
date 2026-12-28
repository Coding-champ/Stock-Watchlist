"""Schema package facade.

Domain modules hold the implementations; this package re-exports every
public schema so existing imports (`from backend.app import schemas`,
`schemas.Stock`, ...) keep working unchanged.
"""

from pydantic import ConfigDict

from .admin import (
    AdminAssetImport,
    AdminAssetItem,
    AdminAssetListResponse,
    AdminAssetUpdate,
)
from .alerts import Alert, AlertBase, AlertCreate, AlertUpdate
from .extended import (
    AnalystData,
    AnalystRecommendation,
    CalendarData,
    CashflowData,
    DividendHistory,
    DividendInfo,
    EarningsBatchItem,
    EarningsBatchRequest,
    EarningsBatchResponse,
    EarningsDate,
    EarningsEstimate,
    ExtendedStockData,
    FinancialRatios,
    HistoricalData,
    HoldersData,
    InstitutionalHolder,
    MutualFundHolder,
    PriceData,
    PriceTargets,
    RiskMetrics,
    SplitHistory,
    StockWithExtendedData,
    VolumeData,
)
from .fundamentals import (
    FundamentalDataResponse,
    StockFundamentalData,
    StockFundamentalDataBase,
)
from .indices import (
    IndexConstituentItem,
    IndexConstituentsResponse,
    IndexLatestPrice,
    IndexSummary,
)
from .legacy import (
    LegacyFundamentalQuarter,
    LegacyFundamentalsResponse,
    LegacyPriceHistoryPoint,
    LegacyPriceHistoryResponse,
    RefreshResultResponse,
    VolumeProfilePeriod,
    VolumeProfilePriceRange,
    VolumeProfileResponse,
    VolumeProfileSummaryResponse,
    VolumeProfileValueArea,
)
from .metrics import (
    AnalystMetrics,
    BetaAdjustedMetrics,
    CalculatedMetrics,
    CrossoverEvent,
    DividendMetrics,
    DrawdownMetrics,
    FibonacciLevels,
    MACDMetrics,
    Phase1BasicIndicators,
    Phase2ValuationScores,
    Phase3AdvancedAnalysis,
    QualityMetrics,
    RiskAdjustedPerformance,
    SMACrossovers,
    SMAMetrics,
    StochasticMetrics,
    SupportResistance,
    SupportResistanceLevel,
    ValueMetrics,
    VolatilityMetrics,
    VolumeMetrics,
    Week52Metrics,
)
from .performance import (
    PerformanceListItem,
    PerformanceListResponse,
    PerformancePricePoint,
    PerformanceSignalMACD,
    PerformanceSignalRSI,
    PerformanceSignals,
)
from .portfolio import (
    InvestmentCheckRequest,
    PortfolioHoldingBuy,
    PortfolioHoldingCreate,
    PortfolioHoldingResponse,
    PortfolioResponse,
)
from .price_data import (
    HistoricalPriceRequest,
    HistoricalPriceResponse,
    StockData,
    StockDataBase,
    StockDataCreate,
    StockPriceData,
    StockPriceDataBase,
)
from .screener import ScreenerFiltersResponse, ScreenerResultItem, ScreenerRunResponse
from .settings import ApplicationSettings, ApplicationSettingsUpdate, ThemePalette
from .stocks import (
    BulkStockAddItem,
    BulkStockAddRequest,
    BulkStockAddResponse,
    Stock,
    StockBase,
    StockCopy,
    StockCreate,
    StockCreateByTicker,
    StockInWatchlist,
    StockInWatchlistBase,
    StockInWatchlistCreate,
    StockInWatchlistUpdate,
    StockMove,
    StockUpdate,
)
from .watchlist_expiry import WatchlistExpiryNotification
from .watchlists import Watchlist, WatchlistBase, WatchlistCreate, WatchlistUpdate

# Cross-domain composites that depend on more than one module.
from .extended import StockWithExtendedData as _StockWithExtendedData  # noqa: F401
from .metrics import CalculatedMetrics as _CalculatedMetrics  # noqa: F401
from .stocks import Stock as _Stock  # noqa: F401
from .watchlists import Watchlist as _Watchlist  # noqa: F401


class WatchlistWithStocks(_Watchlist):
    stocks: list[_Stock] = []

    model_config = ConfigDict(from_attributes=True)


class StockWithCalculatedMetrics(_StockWithExtendedData):
    calculated_metrics: _CalculatedMetrics | None = None

    model_config = ConfigDict(from_attributes=True)


__all__ = [
    'AdminAssetImport',
    'AdminAssetItem',
    'AdminAssetListResponse',
    'AdminAssetUpdate',
    'Alert',
    'AlertBase',
    'AlertCreate',
    'AlertUpdate',
    'AnalystData',
    'AnalystMetrics',
    'AnalystRecommendation',
    'ApplicationSettings',
    'ApplicationSettingsUpdate',
    'BetaAdjustedMetrics',
    'BulkStockAddItem',
    'BulkStockAddRequest',
    'BulkStockAddResponse',
    'CalculatedMetrics',
    'CalendarData',
    'CashflowData',
    'CrossoverEvent',
    'DividendHistory',
    'DividendInfo',
    'DividendMetrics',
    'DrawdownMetrics',
    'EarningsBatchItem',
    'EarningsBatchRequest',
    'EarningsBatchResponse',
    'EarningsDate',
    'EarningsEstimate',
    'ExtendedStockData',
    'FibonacciLevels',
    'FinancialRatios',
    'FundamentalDataResponse',
    'HistoricalData',
    'HistoricalPriceRequest',
    'HistoricalPriceResponse',
    'HoldersData',
    'IndexConstituentItem',
    'IndexConstituentsResponse',
    'IndexLatestPrice',
    'IndexSummary',
    'InstitutionalHolder',
    'InvestmentCheckRequest',
    'LegacyFundamentalQuarter',
    'LegacyFundamentalsResponse',
    'LegacyPriceHistoryPoint',
    'LegacyPriceHistoryResponse',
    'MACDMetrics',
    'MutualFundHolder',
    'PerformanceListItem',
    'PerformanceListResponse',
    'PerformancePricePoint',
    'PerformanceSignalMACD',
    'PerformanceSignalRSI',
    'PerformanceSignals',
    'Phase1BasicIndicators',
    'Phase2ValuationScores',
    'Phase3AdvancedAnalysis',
    'PortfolioHoldingBuy',
    'PortfolioHoldingCreate',
    'PortfolioHoldingResponse',
    'PortfolioResponse',
    'PriceData',
    'PriceTargets',
    'QualityMetrics',
    'RefreshResultResponse',
    'RiskAdjustedPerformance',
    'RiskMetrics',
    'SMACrossovers',
    'SMAMetrics',
    'ScreenerFiltersResponse',
    'ScreenerResultItem',
    'ScreenerRunResponse',
    'SplitHistory',
    'StochasticMetrics',
    'Stock',
    'StockBase',
    'StockCopy',
    'StockCreate',
    'StockCreateByTicker',
    'StockData',
    'StockDataBase',
    'StockDataCreate',
    'StockFundamentalData',
    'StockFundamentalDataBase',
    'StockInWatchlist',
    'StockInWatchlistBase',
    'StockInWatchlistCreate',
    'StockInWatchlistUpdate',
    'StockMove',
    'StockPriceData',
    'StockPriceDataBase',
    'StockUpdate',
    'StockWithCalculatedMetrics',
    'StockWithExtendedData',
    'SupportResistance',
    'SupportResistanceLevel',
    'ThemePalette',
    'ValueMetrics',
    'VolatilityMetrics',
    'VolumeData',
    'VolumeMetrics',
    'VolumeProfilePeriod',
    'VolumeProfilePriceRange',
    'VolumeProfileResponse',
    'VolumeProfileSummaryResponse',
    'VolumeProfileValueArea',
    'Watchlist',
    'WatchlistBase',
    'WatchlistCreate',
    'WatchlistExpiryNotification',
    'WatchlistUpdate',
    'WatchlistWithStocks',
    'Week52Metrics',
]
