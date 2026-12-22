from datetime import date


def test_stock_price_history_start_date_returns_all_matching_prices_in_order(
    client, make_stock, add_prices
):
    stock = make_stock('HIST')
    add_prices(
        stock,
        {
            date(2024, 1, 2): 10.0,
            date(2024, 1, 3): 11.0,
            date(2024, 1, 4): 12.0,
        },
    )

    response = client.get(
        f'/stocks/{stock.id}/price-history',
        params={'start_date': '2024-01-03'},
    )

    assert response.status_code == 200
    data = response.json()
    assert data['count'] == 2
    assert [entry['close'] for entry in data['data']] == [11.0, 12.0]
    assert [entry['date'] for entry in data['data']] == ['2024-01-03', '2024-01-04']
