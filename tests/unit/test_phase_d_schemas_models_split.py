"""Phase D: schemas/models split keeps public imports and metadata."""

from backend.app import models, schemas
from backend.app.database import Base
from backend.app.models import Stock as FacadeStock
from backend.app.models_pkg import Stock as PkgStock
from backend.app.schemas_pkg import Stock as PkgSchemaStock


def test_models_facade_matches_package():
    assert FacadeStock is PkgStock
    assert models.Stock is PkgStock
    assert models.Watchlist.__tablename__ == "watchlists"
    assert models.AssetType.STOCK.value == "stock"


def test_all_tables_registered():
    expected = {
        "alerts",
        "application_settings",
        "asset_price_data",
        "extended_stock_data_cache",
        "holdings",
        "index_constituents",
        "market_indices",
        "portfolios",
        "stock_data",
        "stock_fundamental_data",
        "stock_price_data",
        "stocks",
        "stocks_in_watchlist",
        "watchlist_expiry_notifications",
        "watchlists",
    }
    assert expected.issubset(set(Base.metadata.tables.keys()))


def test_schemas_facade_matches_package():
    assert schemas.Stock is PkgSchemaStock
    assert schemas.IndexSummary.__name__ == "IndexSummary"
    assert schemas.EarningsBatchResponse.__name__ == "EarningsBatchResponse"
    assert schemas.WatchlistWithStocks.__name__ == "WatchlistWithStocks"
    assert schemas.StockWithCalculatedMetrics.__name__ == "StockWithCalculatedMetrics"


def test_schema_instances_still_validate():
    stock = schemas.Stock(
        id=1,
        ticker_symbol="AAPL",
        name="Apple",
        created_at="2024-01-01T00:00:00",
        updated_at="2024-01-01T00:00:00",
    )
    assert stock.ticker_symbol == "AAPL"
    watchlist = schemas.WatchlistWithStocks(
        id=1,
        name="WL",
        created_at="2024-01-01T00:00:00",
        updated_at="2024-01-01T00:00:00",
        stocks=[stock],
    )
    assert len(watchlist.stocks) == 1
