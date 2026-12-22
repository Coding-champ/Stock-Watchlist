"""Characterization tests for write endpoints in routes/stocks.py."""

from unittest.mock import patch

import pytest

from backend.app import models
from backend.app.services.yfinance.client import StockInfo


@pytest.fixture
def fake_stock_info():
    def _fake(ticker_symbol):
        if ticker_symbol == 'UNKNOWN':
            return None
        return StockInfo(
            ticker_symbol,
            {
                'longName': f'{ticker_symbol} Corp',
                'sector': 'Technology',
                'industry': 'Software',
                'country': 'United States',
            },
        )

    with patch('backend.app.services.stock_service.get_stock_info', side_effect=_fake) as mocked:
        yield mocked


NO_LOADING = {'load_historical': 'false', 'load_fundamentals': 'false'}


def _entries(db_session, stock_id):
    return {
        e.watchlist_id: e
        for e in db_session.query(models.StockInWatchlist).filter_by(stock_id=stock_id)
    }


def test_create_stock(client, make_watchlist, fake_stock_info):
    watchlist = make_watchlist()

    response = client.post(
        '/stocks/',
        params=NO_LOADING,
        json={
            'ticker_symbol': ' msft ',
            'name': 'ignored',
            'watchlist_id': watchlist.id,
            'observation_reasons': ['earnings', 'earnings', ' fundamentals '],
            'observation_notes': '  ',
            'currency': 'USD',
        },
    )

    assert response.status_code == 201
    body = response.json()
    assert body['ticker_symbol'] == 'MSFT'
    assert body['name'] == 'MSFT Corp'
    assert body['sector'] == 'Technology'
    assert body['watchlist_id'] == watchlist.id
    assert body['position'] == 0
    assert body['observation_reasons'] == ['earnings', 'fundamentals']
    assert body['observation_notes'] is None
    assert body['currency'] == 'USD'
    fake_stock_info.assert_called_once_with('MSFT')


def test_create_stock_rejects_invalid_observation_reason(client, make_watchlist, fake_stock_info):
    watchlist = make_watchlist()
    response = client.post(
        '/stocks/',
        params=NO_LOADING,
        json={
            'ticker_symbol': 'MSFT',
            'name': 'x',
            'watchlist_id': watchlist.id,
            'observation_reasons': ['gut_feeling'],
        },
    )
    assert response.status_code == 400


def test_create_stock_twice_in_same_watchlist_conflicts(client, make_watchlist, fake_stock_info):
    watchlist = make_watchlist()
    payload = {'ticker_symbol': 'MSFT', 'name': 'x', 'watchlist_id': watchlist.id}

    assert client.post('/stocks/', params=NO_LOADING, json=payload).status_code == 201
    assert client.post('/stocks/', params=NO_LOADING, json=payload).status_code == 409


def test_create_existing_stock_in_second_watchlist_reuses_master_data(
    client, make_watchlist, make_stock, fake_stock_info
):
    first, second = make_watchlist('First'), make_watchlist('Second')
    stock = make_stock('SAP', watchlist=first)

    response = client.post(
        '/stocks/',
        params=NO_LOADING,
        json={
            'ticker_symbol': 'SAP',
            'name': 'x',
            'watchlist_id': second.id,
        },
    )

    assert response.status_code == 201
    assert response.json()['id'] == stock.id
    fake_stock_info.assert_not_called()


def test_create_stock_unknown_ticker(client, make_watchlist, fake_stock_info):
    watchlist = make_watchlist()
    response = client.post(
        '/stocks/',
        params=NO_LOADING,
        json={
            'ticker_symbol': 'UNKNOWN',
            'name': 'x',
            'watchlist_id': watchlist.id,
        },
    )
    assert response.status_code == 404


def test_create_stock_unknown_watchlist(client, fake_stock_info):
    response = client.post(
        '/stocks/',
        params=NO_LOADING,
        json={
            'ticker_symbol': 'MSFT',
            'name': 'x',
            'watchlist_id': 999999,
        },
    )
    assert response.status_code == 404


def test_add_by_ticker(client, make_watchlist, fake_stock_info):
    watchlist = make_watchlist()
    response = client.post(
        '/stocks/add-by-ticker',
        params=NO_LOADING,
        json={
            'ticker_symbol': 'nvda',
            'watchlist_id': watchlist.id,
        },
    )
    assert response.status_code == 201
    assert response.json()['ticker_symbol'] == 'NVDA'


def test_add_by_ticker_unknown_watchlist(client, fake_stock_info):
    response = client.post(
        '/stocks/add-by-ticker',
        params=NO_LOADING,
        json={
            'ticker_symbol': 'NVDA',
            'watchlist_id': 999999,
        },
    )
    assert response.status_code == 404


def test_update_master_and_watchlist_data(client, db_session, make_watchlist, make_stock):
    watchlist = make_watchlist()
    stock = make_stock('SAP', watchlist=watchlist)

    response = client.put(
        f'/stocks/{stock.id}',
        params={'watchlist_id': watchlist.id},
        json={
            'name': 'SAP SE',
            'observation_reasons': ['industry'],
            'observation_notes': ' Cloud ',
        },
    )

    assert response.status_code == 200
    body = response.json()
    assert body['name'] == 'SAP SE'
    assert body['observation_reasons'] == ['industry']
    assert body['observation_notes'] == 'Cloud'


def test_update_unknown_stock(client):
    assert client.put('/stocks/999999', json={'name': 'x'}).status_code == 404


def test_move_stock(client, db_session, make_watchlist, make_stock):
    source, target = make_watchlist('Source'), make_watchlist('Target')
    stock = make_stock('SAP', watchlist=source)

    response = client.put(
        f'/stocks/{stock.id}/move',
        params={'source_watchlist_id': source.id},
        json={'target_watchlist_id': target.id},
    )

    assert response.status_code == 200
    assert response.json()['watchlist_id'] == target.id
    assert set(_entries(db_session, stock.id)) == {target.id}


def test_move_stock_to_same_watchlist(client, make_watchlist, make_stock):
    watchlist = make_watchlist()
    stock = make_stock('SAP', watchlist=watchlist)
    response = client.put(
        f'/stocks/{stock.id}/move',
        params={'source_watchlist_id': watchlist.id},
        json={'target_watchlist_id': watchlist.id},
    )
    assert response.status_code == 400


def test_copy_stock(client, db_session, make_watchlist, make_stock):
    source, target = make_watchlist('Source'), make_watchlist('Target')
    stock = make_stock('SAP', watchlist=source)

    response = client.post(
        f'/stocks/{stock.id}/copy',
        params={'source_watchlist_id': source.id},
        json={'target_watchlist_id': target.id},
    )

    assert response.status_code == 201
    assert response.json()['watchlist_id'] == target.id
    assert set(_entries(db_session, stock.id)) == {source.id, target.id}


def test_copy_stock_already_in_target_conflicts(client, make_watchlist, make_stock, db_session):
    source, target = make_watchlist('Source'), make_watchlist('Target')
    stock = make_stock('SAP', watchlist=source)
    db_session.add(
        models.StockInWatchlist(
            watchlist_id=target.id,
            stock_id=stock.id,
            position=0,
            observation_reasons=[],
        )
    )
    db_session.flush()

    response = client.post(
        f'/stocks/{stock.id}/copy',
        params={'source_watchlist_id': source.id},
        json={'target_watchlist_id': target.id},
    )

    assert response.status_code == 409


def test_copy_stock_not_in_source(client, make_watchlist, make_stock):
    source, target = make_watchlist('Source'), make_watchlist('Target')
    stock = make_stock('SAP')
    response = client.post(
        f'/stocks/{stock.id}/copy',
        params={'source_watchlist_id': source.id},
        json={'target_watchlist_id': target.id},
    )
    assert response.status_code == 404


def test_delete_requires_watchlist_or_flag(client, make_stock):
    stock = make_stock('SAP')
    assert client.delete(f'/stocks/{stock.id}').status_code == 400


def test_delete_from_watchlist_reindexes_positions(client, db_session, make_watchlist, make_stock):
    watchlist = make_watchlist()
    first = make_stock('A', watchlist=watchlist, position=0)
    make_stock('B', watchlist=watchlist, position=1)
    third = make_stock('C', watchlist=watchlist, position=2)

    response = client.delete(f'/stocks/{first.id}', params={'watchlist_id': watchlist.id})

    assert response.status_code == 204
    assert db_session.get(models.Stock, first.id) is not None
    assert _entries(db_session, third.id)[watchlist.id].position == 1


def test_delete_from_watchlist_not_member(client, make_watchlist, make_stock):
    watchlist = make_watchlist()
    stock = make_stock('SAP')
    response = client.delete(f'/stocks/{stock.id}', params={'watchlist_id': watchlist.id})
    assert response.status_code == 404


def test_delete_completely(client, db_session, make_watchlist, make_stock, add_prices):
    watchlist = make_watchlist()
    stock = make_stock('SAP', watchlist=watchlist)
    stock_id = stock.id

    response = client.delete(f'/stocks/{stock_id}', params={'delete_completely': 'true'})

    assert response.status_code == 204
    db_session.expire_all()
    assert db_session.get(models.Stock, stock_id) is None
    assert _entries(db_session, stock_id) == {}


def test_delete_completely_unknown_stock(client):
    response = client.delete('/stocks/999999', params={'delete_completely': 'true'})
    assert response.status_code == 404
