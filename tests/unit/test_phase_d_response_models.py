"""Phase D (hybrid): typed response models on stable endpoints.

Complex chart/metrics payloads stay untyped for now; the stable list/detail
and legacy stock-data payloads are pinned against the new schemas.
"""

from backend.app import schemas
from backend.app.main import app


def _operation(path, method):
    return app.openapi()['paths'][path][method.lower()]


def test_indices_list_and_detail_use_index_summary():
    assert _operation('/indices', 'get')['responses']['200']['content']['application/json'][
        'schema'
    ] == {'$ref': '#/components/schemas/IndexSummary'} or 'IndexSummary' in str(
        _operation('/indices', 'get')
    )
    assert 'IndexSummary' in str(_operation('/indices/{ticker_symbol}', 'get'))


def test_indices_constituents_use_typed_response():
    assert 'IndexConstituentsResponse' in str(
        _operation('/indices/{ticker_symbol}/constituents', 'get')
    )


def test_screener_endpoints_use_typed_responses():
    assert 'ScreenerRunResponse' in str(_operation('/screener/run', 'get'))
    assert 'ScreenerFiltersResponse' in str(_operation('/screener/filters', 'get'))


def test_stock_data_legacy_and_volume_profile_use_typed_responses():
    assert 'LegacyPriceHistoryResponse' in str(
        _operation('/stock-data/{stock_id}/price-history', 'get')
    )
    assert 'LegacyFundamentalsResponse' in str(
        _operation('/stock-data/{stock_id}/fundamentals', 'get')
    )
    assert 'RefreshResultResponse' in str(
        _operation('/stock-data/{stock_id}/refresh-history', 'post')
    )
    assert 'RefreshResultResponse' in str(
        _operation('/stock-data/{stock_id}/refresh-fundamentals', 'post')
    )
    assert 'VolumeProfileResponse' in str(
        _operation('/stock-data/{stock_id}/volume-profile', 'get')
    )
    assert 'VolumeProfileSummaryResponse' in str(
        _operation('/stock-data/{stock_id}/volume-profile/summary', 'get')
    )


def test_canonical_refresh_endpoints_use_typed_response():
    assert 'RefreshResultResponse' in str(
        _operation('/stocks/{stock_id}/price-history/refresh', 'post')
    )
    assert 'RefreshResultResponse' in str(
        _operation('/stocks/{stock_id}/fundamentals/refresh', 'post')
    )


def test_new_schemas_accept_current_payload_shapes():
    index = schemas.IndexSummary(
        id=1,
        ticker_symbol='^GSPC',
        name='S&P 500',
        region='US',
        index_type='broad_market',
        calculation_method='market_cap_weighted',
        benchmark_index=None,
        description=None,
        latest_price=5000.0,
    )
    assert index.ticker_symbol == '^GSPC'

    # IndexService.get_index_latest_price returns a dict, not a float.
    index_with_dict_price = schemas.IndexSummary(
        id=26,
        ticker_symbol='^FCHI',
        name='CAC 40',
        latest_price={
            'ticker_symbol': '^FCHI',
            'date': '2026-12-11',
            'open': 8135.6,
            'high': 8230.2,
            'low': 8086.2,
            'close': 8230.2,
            'volume': 0,
            'currency': 'EUR',
        },
    )
    assert index_with_dict_price.latest_price.close == 8230.2

    legacy_history = schemas.LegacyPriceHistoryResponse(
        stock_id=1,
        ticker_symbol='AAPL',
        count=1,
        date_range={'start': '2024-01-02', 'end': '2024-01-02'},
        data=[{'date': '2024-01-02', 'close': 10.0, 'volume': 100}],
    )
    assert legacy_history.data[0].close == 10.0

    screener = schemas.ScreenerRunResponse(
        total=1,
        page=1,
        page_size=25,
        results=[{'id': 1, 'ticker_symbol': 'AAPL', 'name': 'Apple'}],
        sort='ticker_symbol',
        order='asc',
    )
    assert screener.results[0].ticker_symbol == 'AAPL'
