from datetime import date


def test_stock_data_start_date_returns_all_matching_prices_in_order(client, make_stock, add_prices):
    stock = make_stock("HIST")
    add_prices(stock, {
        date(2024, 1, 2): 10.0,
        date(2024, 1, 3): 11.0,
        date(2024, 1, 4): 12.0,
    })

    response = client.get(
        f"/stock-data/{stock.id}",
        params={"start_date": "2024-01-03"},
    )

    assert response.status_code == 200
    assert [entry["current_price"] for entry in response.json()] == [11.0, 12.0]
    assert [entry["timestamp"][:10] for entry in response.json()] == ["2024-01-03", "2024-01-04"]
