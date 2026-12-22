"""Model package facade.

Domain modules hold the SQLAlchemy models; this package re-exports every
public model so existing imports (`from backend.app.models import Stock`,
`from backend.app import models`) keep working unchanged. Importing this
package registers all tables on Base.metadata.
"""

from .alerts import Alert
from .assets import AssetPriceData
from .core import ApplicationSetting, AssetType
from .indices import IndexConstituent, MarketIndex
from .portfolio import DEFAULT_PORTFOLIO_NAME, Holding, Portfolio
from .stocks import (
    ExtendedStockDataCache,
    Stock,
    StockData,
    StockFundamentalData,
    StockPriceData,
)
from .watchlists import StockInWatchlist, Watchlist, WatchlistExpiryNotification

__all__ = [
    'Alert',
    'ApplicationSetting',
    'AssetPriceData',
    'AssetType',
    'DEFAULT_PORTFOLIO_NAME',
    'ExtendedStockDataCache',
    'Holding',
    'IndexConstituent',
    'MarketIndex',
    'Portfolio',
    'Stock',
    'StockData',
    'StockFundamentalData',
    'StockInWatchlist',
    'StockPriceData',
    'Watchlist',
    'WatchlistExpiryNotification',
]
