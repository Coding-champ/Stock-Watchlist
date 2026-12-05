"""Characterization tests for read endpoints in routes/stocks.py.

They pin the current behaviour so the router can be split safely.
"""
from datetime import date, datetime

from fastapi.testclient import TestClient

from backend.app import models
from backend.app.main import app


def test_list_stocks_empty(client):
    response = client.get("/stocks/")
    assert response.status_code == 200
    assert response.json() == []


def test_list_stocks_excludes_inactive_and_attaches_latest_data(client, make_stock, add_prices, add_extended_cache):
    active = make_stock("AAPL")
    make_stock("OLD", is_active=False)
    add_prices(active, {date(2024, 1, 2): 100.0, date(2024, 1, 3): 105.5})
    add_extended_cache(active, {"financial_ratios": {"pe_ratio": 28.4}, "website": "apple.com"})

    response = client.get("/stocks/")

    assert response.status_code == 200
    body = response.json()
    assert [s["ticker_symbol"] for s in body] == ["AAPL"]
    latest = body[0]["latest_data"]
    assert latest["current_price"] == 105.5
    assert latest["pe_ratio"] == 28.4
    assert latest["timestamp"].startswith("2024-01-03")


def test_list_stocks_without_prices_has_no_latest_data(client, make_stock):
    make_stock("MSFT")
    body = client.get("/stocks/").json()
    assert body[0]["latest_data"] is None


def test_list_stocks_sorting(client, make_stock):
    make_stock("BBB", name="Beta")
    make_stock("AAA", name="Alpha")
    make_stock("CCC", name="Gamma")

    asc = client.get("/stocks/", params={"sort_by": "name"}).json()
    desc = client.get("/stocks/", params={"sort_by": "name", "sort_order": "desc"}).json()

    assert [s["name"] for s in asc] == ["Alpha", "Beta", "Gamma"]
    assert [s["name"] for s in desc] == ["Gamma", "Beta", "Alpha"]


def test_list_stocks_in_watchlist_ordered_by_position(client, make_watchlist, make_stock):
    watchlist = make_watchlist()
    make_stock("SECOND", watchlist=watchlist, position=1)
    make_stock("FIRST", watchlist=watchlist, position=0)
    make_stock("ELSEWHERE")

    body = client.get("/stocks/", params={"watchlist_id": watchlist.id}).json()

    assert [s["ticker_symbol"] for s in body] == ["FIRST", "SECOND"]
    assert all(s["watchlist_id"] == watchlist.id for s in body)
    assert [s["position"] for s in body] == [0, 1]
    assert all(s["watchlist_added_at"] for s in body)


def test_list_stocks_in_watchlist_includes_membership_timestamp(client, db_session, make_watchlist, make_stock):
    watchlist = make_watchlist()
    watchlist.created_at = datetime(2023, 1, 1, 12, 0)
    stock = make_stock("SAP", watchlist=watchlist)
    entry = db_session.query(models.StockInWatchlist).filter_by(
        watchlist_id=watchlist.id, stock_id=stock.id
    ).one()
    entry.created_at = datetime(2024, 1, 2, 12, 30)
    db_session.flush()

    response = client.get("/stocks/", params={"watchlist_id": watchlist.id})

    assert response.status_code == 200
    assert response.json()[0]["watchlist_added_at"] == "2024-01-02T12:30:00"


def test_watchlist_added_at_is_not_before_watchlist_creation(client, db_session, make_watchlist, make_stock):
    watchlist = make_watchlist()
    stock = make_stock("LEGACY", watchlist=watchlist)
    entry = db_session.query(models.StockInWatchlist).filter_by(
        watchlist_id=watchlist.id, stock_id=stock.id
    ).one()
    watchlist.created_at = datetime(2026, 1, 1, 8, 0)
    entry.created_at = datetime(2025, 11, 3, 8, 0)
    db_session.flush()

    response = client.get("/stocks/", params={"watchlist_id": watchlist.id})

    assert response.status_code == 200
    assert response.json()[0]["watchlist_added_at"] == "2026-01-01T08:00:00"


def test_get_stock_not_found(client):
    response = client.get("/stocks/999999")
    assert response.status_code == 404


def test_get_stock_with_watchlist_context(client, db_session, make_watchlist, make_stock):
    watchlist = make_watchlist()
    stock = make_stock("SAP", watchlist=watchlist)
    entry = db_session.query(models.StockInWatchlist).filter_by(stock_id=stock.id).one()
    entry.observation_reasons = ["earnings"]
    entry.observation_notes = "Q3 abwarten"
    entry.currency = "EUR"
    db_session.flush()

    body = client.get(f"/stocks/{stock.id}", params={"watchlist_id": watchlist.id}).json()

    assert body["ticker_symbol"] == "SAP"
    assert body["watchlist_id"] == watchlist.id
    assert body["observation_reasons"] == ["earnings"]
    assert body["observation_notes"] == "Q3 abwarten"
    assert body["currency"] == "EUR"


def test_get_stock_without_watchlist_context(client, make_stock):
    stock = make_stock("NVDA")
    body = client.get(f"/stocks/{stock.id}").json()
    assert body["watchlist_id"] is None
    assert body["observation_reasons"] == []


def test_search_db_matches_name_ticker_and_isin(client, make_stock):
    make_stock("AAPL", name="Apple Inc.", isin="US0378331005")
    make_stock("MSFT", name="Microsoft Corp.")
    make_stock("APPX", name="Archived Apple", is_active=False)

    by_name = client.get("/stocks/search-db/", params={"q": "apple"}).json()
    by_ticker = client.get("/stocks/search-db/", params={"q": "msf"}).json()
    by_isin = client.get("/stocks/search-db/", params={"q": "US03783"}).json()

    assert [s["ticker_symbol"] for s in by_name] == ["AAPL"]
    assert [s["ticker_symbol"] for s in by_ticker] == ["MSFT"]
    assert [s["ticker_symbol"] for s in by_isin] == ["AAPL"]


def test_search_db_requires_query(client):
    assert client.get("/stocks/search-db/").status_code == 422


def test_price_history_empty(client, make_stock):
    stock = make_stock("EMPTY")
    body = client.get(f"/stocks/{stock.id}/price-history").json()
    assert body == {
        "stock_id": stock.id,
        "ticker_symbol": "EMPTY",
        "count": 0,
        "date_range": {"start": None, "end": None},
        "data": [],
    }


def test_price_history_with_date_filter(client, make_stock, add_prices):
    stock = make_stock("HIST")
    add_prices(stock, {
        date(2024, 1, 2): 10.0,
        date(2024, 1, 3): 11.0,
        date(2024, 1, 4): 12.0,
    })

    full = client.get(f"/stocks/{stock.id}/price-history").json()
    filtered = client.get(
        f"/stocks/{stock.id}/price-history",
        params={"start_date": "2024-01-03", "end_date": "2024-01-04"},
    ).json()

    assert full["count"] == 3
    assert full["date_range"] == {"start": "2024-01-02", "end": "2024-01-04"}
    assert filtered["count"] == 2
    assert sorted(p["close"] for p in filtered["data"]) == [11.0, 12.0]


def test_price_history_not_found(client):
    assert client.get("/stocks/999999/price-history").status_code == 404


def test_data_quality_without_data(client, make_stock):
    stock = make_stock("DQ")
    body = client.get(f"/stocks/{stock.id}/data-quality").json()
    assert body["stock_id"] == stock.id
    assert body["price_data"]["has_data"] is False
    assert body["fundamental_data"]["has_data"] is False
    assert body["overall_status"] == "incomplete"


def test_peers_without_sector_returns_empty(client, make_stock):
    stock = make_stock("NOSEC")
    body = client.get(f"/stocks/{stock.id}/peers").json()
    assert body == {"stock_id": stock.id, "ticker": "NOSEC", "peers": []}


def test_peers_uses_market_cap_from_cache(client, make_stock, add_extended_cache):
    stock = make_stock("AAPL", sector="Technology")
    big = make_stock("MSFT", sector="Technology")
    small = make_stock("ORCL", sector="Technology")
    add_extended_cache(big, {"marketCap": 3_000})
    add_extended_cache(small, {"market_cap": 400})

    body = client.get(f"/stocks/{stock.id}/peers").json()

    assert body["used_mock"] is False
    assert [(p["ticker"], p["value"]) for p in body["peers"]] == [("MSFT", 3000), ("ORCL", 400)]


def test_peers_mock_fallback_currently_fails(client, make_stock):
    # Known bug: the mock fallback hits an UnboundLocalError (local `datetime`
    # import inside the peer loop) and returns 500 instead of invented peers.
    stock = make_stock("LONELY", sector="Utilities")
    raw_client = TestClient(app, raise_server_exceptions=False)

    response = raw_client.get(f"/stocks/{stock.id}/peers", params={"limit": 3})

    assert response.status_code == 500
