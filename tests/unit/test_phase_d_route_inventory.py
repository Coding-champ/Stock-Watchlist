"""Phase D: pin the active /stocks and /stock-data route inventory.

Canonical prefix is /stocks. The four /stock-data aliases for price-history
and fundamentals are legacy and must stay marked deprecated until callers
migrate (see docs/api_route_inventory.md).
"""

from backend.app.main import app

LEGACY_ALIASES = {
    ('GET', '/stock-data/{stock_id}/price-history'),
    ('POST', '/stock-data/{stock_id}/refresh-history'),
    ('GET', '/stock-data/{stock_id}/fundamentals'),
    ('POST', '/stock-data/{stock_id}/refresh-fundamentals'),
}

CANONICAL_STOCKS_PATHS = {
    '/stocks/{stock_id}/price-history',
    '/stocks/{stock_id}/price-history/refresh',
    '/stocks/{stock_id}/fundamentals',
    '/stocks/{stock_id}/fundamentals/refresh',
    '/stocks/{stock_id}/fundamentals/timeseries',
    '/stocks/{stock_id}/calendar',
    '/stocks/{stock_id}/extended-data',
    '/stocks/{stock_id}/detailed',
    '/stocks/{stock_id}/with-calculated-metrics',
    '/stocks/{stock_id}/fast-data',
    '/stocks/{stock_id}/update-market-data',
    '/stocks/{stock_id}/analyst-ratings',
    '/stocks/{stock_id}/peers',
    '/stocks/{stock_id}/seasonality',
    '/stocks/{stock_id}/data-quality',
    '/stocks/{stock_id}/benchmark-comparison',
    '/stocks/earnings-batch',
    '/stocks/search/{query}',
    '/stocks/search-db/',
    '/stocks/performance',
}

STOCK_DATA_ONLY_PATHS = {
    '/stock-data/{stock_id}/chart',
    '/stock-data/{stock_id}/chart/intraday',
    '/stock-data/{stock_id}/technical-indicators',
    '/stock-data/{stock_id}/calculated-metrics',
    '/stock-data/{stock_id}/divergence-analysis',
    '/stock-data/{stock_id}/volume-profile',
    '/stock-data/{stock_id}/volume-profile/summary',
}


def _openapi_paths():
    return app.openapi()['paths']


def test_canonical_stocks_paths_exist():
    paths = _openapi_paths()
    for path in CANONICAL_STOCKS_PATHS:
        assert path in paths, f'missing canonical path {path}'


def test_stock_data_only_paths_exist():
    paths = _openapi_paths()
    for path in STOCK_DATA_ONLY_PATHS:
        assert path in paths, f'missing stock-data path {path}'


def test_legacy_aliases_are_deprecated():
    paths = _openapi_paths()
    for method, path in LEGACY_ALIASES:
        operation = paths[path][method.lower()]
        assert operation.get('deprecated') is True, f'{method} {path} must be deprecated'


def test_canonical_paths_are_not_deprecated():
    paths = _openapi_paths()
    for path in CANONICAL_STOCKS_PATHS | STOCK_DATA_ONLY_PATHS:
        for operation in paths[path].values():
            assert operation.get('deprecated') is not True, f'{path} must not be deprecated'
