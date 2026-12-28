"""Query-Count-Tests zur Verifikation der beseitigten N+1-Abfragen."""

from contextlib import contextmanager
from datetime import date, timedelta

from sqlalchemy import event


@contextmanager
def _count_select_queries(db_session):
    """Zählt ausgeführte SELECT-Statements innerhalb des Blocks."""
    bind = db_session.get_bind()
    statements = []

    def _before_execute(conn, cursor, statement, parameters, context, executemany):
        if statement.lstrip().upper().startswith('SELECT'):
            statements.append(statement)

    event.listen(bind, 'before_cursor_execute', _before_execute)
    try:
        yield statements
    finally:
        event.remove(bind, 'before_cursor_execute', _before_execute)


def test_admin_assets_uses_constant_query_count(client, db_session, make_stock, add_prices):
    today = date.today()
    for idx in range(5):
        stock = make_stock(f'ADM{idx}', name=f'Admin Asset {idx}')
        add_prices(
            stock,
            {
                today - timedelta(days=2): 10.0 + idx,
                today - timedelta(days=1): 11.0 + idx,
            },
        )

    with _count_select_queries(db_session) as queries:
        resp = client.get('/admin/assets')

    assert resp.status_code == 200
    body = resp.json()
    assert body['total'] == 5
    assert all(item['price_record_count'] == 2 for item in body['items'])
    assert len(queries) <= 2


def test_stocks_list_and_search_use_constant_query_count(
    client, db_session, make_watchlist, make_stock, add_prices, add_extended_cache
):
    watchlist = make_watchlist('Batch WL')
    today = date.today()
    for idx in range(5):
        stock = make_stock(f'BAT{idx}', name=f'Batch Corp {idx}', watchlist=watchlist, position=idx)
        add_prices(stock, {today - timedelta(days=1): 100.0 + idx})
        add_extended_cache(
            stock,
            {
                'financial_ratios': {'pe_ratio': 15.0 + idx},
                'irWebsite': f'https://ir{idx}.example.com',
            },
        )

    with _count_select_queries(db_session) as all_queries:
        resp_all = client.get('/stocks/')

    assert resp_all.status_code == 200
    items = resp_all.json()
    assert len(items) == 5
    assert all(item['latest_data']['pe_ratio'] is not None for item in items)
    assert all(item['ir_website'].startswith('https://ir') for item in items)
    assert len(all_queries) <= 3

    with _count_select_queries(db_session) as wl_queries:
        resp_wl = client.get('/stocks/', params={'watchlist_id': watchlist.id})

    assert resp_wl.status_code == 200
    assert len(resp_wl.json()) == 5
    assert len(wl_queries) <= 3

    with _count_select_queries(db_session) as search_queries:
        resp_search = client.get('/stocks/search-db/', params={'q': 'Batch'})

    assert resp_search.status_code == 200
    assert len(resp_search.json()) == 5
    assert all(item['watchlist_id'] == watchlist.id for item in resp_search.json())
    assert len(search_queries) <= 4


def test_peers_uses_constant_query_count_and_does_not_load_unrelated_stocks(
    client, db_session, make_stock, add_prices, add_extended_cache
):
    today = date.today()
    target = make_stock('TECH0', sector='Technology')
    other_sector = make_stock('UTIL0', sector='Utilities')
    add_extended_cache(other_sector, {'marketCap': 9999})

    for idx in range(1, 5):
        peer = make_stock(f'TECH{idx}', sector='Technology')
        add_extended_cache(peer, {'marketCap': 1000 * idx})
        add_prices(
            peer,
            {
                today - timedelta(days=30): 100.0,
                today - timedelta(days=1): 110.0 + idx,
            },
        )

    with _count_select_queries(db_session) as queries:
        resp = client.get(f'/stocks/{target.id}/peers', params={'limit': 5})

    assert resp.status_code == 200
    body = resp.json()
    assert len(body['peers']) == 4
    assert all(p['performance'] is not None for p in body['peers'])
    # Statt 1 + 5*N Queries bleiben die Select-Queries konstant bei maximal 5
    assert len(queries) <= 5

    # Ohne Sektor-Treffer werden keine fremden Branchen-Aktien geladen oder zurückgegeben
    empty_resp = client.get(f'/stocks/{other_sector.id}/peers', params={'limit': 5})
    assert empty_resp.status_code == 200
    assert empty_resp.json()['peers'] == []
