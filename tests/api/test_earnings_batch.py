"""Tests for POST /stocks/earnings-batch (Phase E).

The provider function is patched, so no live yfinance access is needed.
Partial failures must stay per-stock instead of failing the whole batch.
"""

from unittest.mock import patch

import pytest

from backend.app.config import settings

CALENDAR_PATH = 'backend.app.routes.stocks_subrouters.market_data.get_stock_calendar_and_earnings'
FAST_PATH = 'backend.app.routes.stocks_subrouters.market_data._get_fast_market_data'


def _calendar(ticker):
    return {'ticker': ticker, 'next_earnings_date': 1893456000, 'forward_eps': 1.5}


def test_earnings_batch_returns_per_stock_results(client, make_stock):
    ok_stock = make_stock('AAPL')
    failing_stock = make_stock('FAIL')

    def fake_calendar(ticker):
        if ticker == 'FAIL':
            return None
        return _calendar(ticker)

    with (
        patch(CALENDAR_PATH, side_effect=fake_calendar),
        patch(FAST_PATH, return_value={'timezone': 'America/New_York'}),
    ):
        response = client.post(
            '/stocks/earnings-batch',
            json={'stock_ids': [ok_stock.id, failing_stock.id, 999999]},
        )

    assert response.status_code == 200
    body = response.json()
    assert body['requested_count'] == 3
    assert body['ok_count'] == 1
    assert body['failed_count'] == 2

    by_id = {item['stock_id']: item for item in body['results']}
    assert by_id[ok_stock.id]['status'] == 'ok'
    assert by_id[ok_stock.id]['ticker_symbol'] == 'AAPL'
    assert by_id[ok_stock.id]['calendar']['next_earnings_date'] == 1893456000
    assert by_id[ok_stock.id]['timezone'] == 'America/New_York'
    assert by_id[failing_stock.id]['status'] == 'error'
    assert by_id[999999]['status'] == 'not_found'


def test_earnings_batch_deduplicates_ids(client, make_stock):
    stock = make_stock('MSFT')

    with patch(CALENDAR_PATH, return_value=_calendar('MSFT')):
        response = client.post(
            '/stocks/earnings-batch',
            json={'stock_ids': [stock.id, stock.id]},
        )

    assert response.status_code == 200
    body = response.json()
    assert body['requested_count'] == 1
    assert len(body['results']) == 1


def test_earnings_batch_provider_exception_is_partial(client, make_stock):
    ok_stock = make_stock('OKCO')
    bad_stock = make_stock('BOOM')

    def fake_calendar(ticker):
        if ticker == 'BOOM':
            raise RuntimeError('provider exploded')
        return _calendar(ticker)

    with patch(CALENDAR_PATH, side_effect=fake_calendar):
        response = client.post(
            '/stocks/earnings-batch',
            json={'stock_ids': [ok_stock.id, bad_stock.id]},
        )

    assert response.status_code == 200
    body = response.json()
    assert body['ok_count'] == 1
    assert body['failed_count'] == 1
    # Internal exception text must not leak to the client.
    assert 'provider exploded' not in response.text


def test_earnings_batch_rejects_oversized_request(client):
    too_many = list(range(1, settings.max_bulk_identifiers + 2))
    response = client.post('/stocks/earnings-batch', json={'stock_ids': too_many})
    assert response.status_code == 400


def test_earnings_batch_rejects_empty_request(client):
    response = client.post('/stocks/earnings-batch', json={'stock_ids': []})
    assert response.status_code == 422
