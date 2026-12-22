"""Incremental price fetching: only missing head/tail bars are downloaded.

The fake orchestrator records every ``get_history`` call and serves bars from
a fixed in-memory series, filtered by the requested period/start/end window
the same way yfinance would. Tests assert on the recorded calls (the actual
network payload) as well as on the resulting database rows.
"""

from datetime import date, timedelta
from types import SimpleNamespace

import pandas as pd
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.app.database import Base
from backend.app.models import AssetPriceData, AssetType, Stock, StockPriceData
from backend.app.services.asset_price_service import AssetPriceService
from backend.app.services.historical_price_service import HistoricalPriceService
from backend.app.services.yfinance.price_periods import period_to_days

TODAY = date.today()
STORED_START = TODAY - timedelta(days=60)
STORED_END = TODAY - timedelta(days=10)


def _series(start: date, end: date, close: float = 100.0) -> pd.DataFrame:
    index = pd.date_range(start, end, freq='D')
    return pd.DataFrame(
        {
            'Open': close,
            'High': close,
            'Low': close,
            'Close': close,
            'Volume': 1000,
            'Dividends': 0.0,
            'Stock Splits': 0.0,
        },
        index=index,
    )


class FakeOrchestrator:
    """Serves daily bars for [series_start, TODAY] and records every call."""

    def __init__(self, series_start: date, close: float = 100.0):
        self.series = _series(series_start, TODAY, close=close)
        self.calls = []

    def get_history(
        self, symbol, asset_type=None, period='1mo', interval='1d', start=None, end=None
    ):
        self.calls.append(
            {
                'symbol': symbol,
                'period': period,
                'interval': interval,
                'start': start,
                'end': end,
            }
        )
        frame = self.series
        if start:
            frame = frame[frame.index >= pd.Timestamp(start)]
        if end:
            frame = frame[frame.index < pd.Timestamp(end)]
        if not start and not end:
            if period == 'max':
                pass
            elif period == 'ytd':
                frame = frame[frame.index >= pd.Timestamp(date(TODAY.year, 1, 1))]
            else:
                frame = frame[
                    frame.index >= pd.Timestamp(TODAY - timedelta(days=period_to_days(period)))
                ]
        return SimpleNamespace(frame=frame.copy(), metadata={'exchange': 'TEST', 'currency': 'USD'})


@pytest.fixture
def db_session():
    engine = create_engine('sqlite:///:memory:')
    Base.metadata.create_all(engine)
    session = sessionmaker(bind=engine)()
    yield session
    session.close()
    engine.dispose()


def _seed_asset_prices(db_session, ticker='^GSPC'):
    for day in pd.date_range(STORED_START, STORED_END, freq='D'):
        db_session.add(
            AssetPriceData(
                asset_type=AssetType.INDEX,
                ticker_symbol=ticker,
                date=day.date(),
                close=100.0,
            )
        )
    db_session.commit()


def _seed_stock_prices(db_session, stock_id):
    for day in pd.date_range(STORED_START, STORED_END, freq='D'):
        db_session.add(StockPriceData(stock_id=stock_id, date=day.date(), close=100.0))
    db_session.commit()


def _make_asset_service(db_session, fake):
    service = AssetPriceService.__new__(AssetPriceService)
    service.db = db_session
    service.market_data = fake
    return service


def _make_historical_service(db_session, fake):
    service = HistoricalPriceService.__new__(HistoricalPriceService)
    service.db = db_session
    service.market_data = fake
    return service


# ---------------------------------------------------------------------------
# AssetPriceService (indices etc.)
# ---------------------------------------------------------------------------


def test_asset_max_period_fetches_only_missing_tail(db_session):
    _seed_asset_prices(db_session)
    fake = FakeOrchestrator(series_start=STORED_START - timedelta(days=365))
    service = _make_asset_service(db_session, fake)

    result = service.load_and_save_price_data('^GSPC', AssetType.INDEX, period='max')

    assert result['success'] is True
    # Exactly one tail fetch starting at stored_end - overlap, no full history.
    assert len(fake.calls) == 1
    call = fake.calls[0]
    assert call['start'] == (STORED_END - timedelta(days=7)).isoformat()
    assert call['end'] is None

    rows = (
        db_session.query(AssetPriceData)
        .filter(AssetPriceData.ticker_symbol == '^GSPC')
        .order_by(AssetPriceData.date)
        .all()
    )
    assert rows[0].date == STORED_START
    assert rows[-1].date == TODAY
    assert len(rows) == (TODAY - STORED_START).days + 1


def test_asset_bounded_period_fetches_missing_head_and_tail(db_session):
    _seed_asset_prices(db_session)
    fake = FakeOrchestrator(series_start=STORED_START - timedelta(days=365))
    service = _make_asset_service(db_session, fake)

    result = service.load_and_save_price_data('^GSPC', AssetType.INDEX, period='1y')

    assert result['success'] is True
    assert len(fake.calls) == 2
    tail, head = fake.calls
    assert tail['start'] == (STORED_END - timedelta(days=7)).isoformat()
    assert head['end'] == (STORED_START + timedelta(days=1)).isoformat()
    assert head['start'] == (TODAY - timedelta(days=365)).isoformat()

    count = db_session.query(AssetPriceData).filter(AssetPriceData.ticker_symbol == '^GSPC').count()
    assert count == (TODAY - (TODAY - timedelta(days=365))).days + 1


def test_asset_empty_db_fetches_full_period(db_session):
    fake = FakeOrchestrator(series_start=TODAY - timedelta(days=30))
    service = _make_asset_service(db_session, fake)

    result = service.load_and_save_price_data('^GSPC', AssetType.INDEX, period='1mo')

    assert result['success'] is True
    assert len(fake.calls) == 1
    assert fake.calls[0]['start'] is None
    assert fake.calls[0]['period'] == '1mo'
    assert result['count'] > 0


def test_asset_force_refresh_fetches_full_period(db_session):
    _seed_asset_prices(db_session)
    fake = FakeOrchestrator(series_start=STORED_START - timedelta(days=365))
    service = _make_asset_service(db_session, fake)

    result = service.load_and_save_price_data(
        '^GSPC', AssetType.INDEX, period='max', force_refresh=True
    )

    assert result['success'] is True
    assert len(fake.calls) == 1
    assert fake.calls[0]['start'] is None
    assert fake.calls[0]['period'] == 'max'


def test_asset_up_to_date_returns_zero_without_error(db_session):
    for day in pd.date_range(STORED_START, TODAY, freq='D'):
        db_session.add(
            AssetPriceData(
                asset_type=AssetType.INDEX,
                ticker_symbol='^GSPC',
                date=day.date(),
                close=100.0,
            )
        )
    db_session.commit()
    fake = FakeOrchestrator(series_start=STORED_START)
    # Provider has nothing new beyond TODAY; tail window still returns the
    # overlap bars, which upsert to the same values.
    service = _make_asset_service(db_session, fake)

    result = service.load_and_save_price_data('^GSPC', AssetType.INDEX, period='max')

    assert result['success'] is True
    assert fake.calls[0]['start'] == (TODAY - timedelta(days=7)).isoformat()


# ---------------------------------------------------------------------------
# HistoricalPriceService (stocks)
# ---------------------------------------------------------------------------


@pytest.fixture
def stock(db_session):
    stock = Stock(ticker_symbol='AAPL', name='Apple')
    db_session.add(stock)
    db_session.commit()
    db_session.refresh(stock)
    return stock


def test_stock_max_period_fetches_only_missing_tail(db_session, stock):
    _seed_stock_prices(db_session, stock.id)
    fake = FakeOrchestrator(series_start=STORED_START - timedelta(days=365))
    service = _make_historical_service(db_session, fake)

    result = service.load_and_save_historical_prices(stock.id, period='max')

    assert result['success'] is True
    assert len(fake.calls) == 1
    assert fake.calls[0]['start'] == (STORED_END - timedelta(days=7)).isoformat()
    assert fake.calls[0]['end'] is None

    rows = (
        db_session.query(StockPriceData)
        .filter(StockPriceData.stock_id == stock.id)
        .order_by(StockPriceData.date)
        .all()
    )
    assert rows[0].date == STORED_START
    assert rows[-1].date == TODAY


def test_stock_force_refresh_fetches_full_period(db_session, stock):
    _seed_stock_prices(db_session, stock.id)
    fake = FakeOrchestrator(series_start=STORED_START - timedelta(days=365))
    service = _make_historical_service(db_session, fake)

    result = service.load_and_save_historical_prices(stock.id, period='max', force_refresh=True)

    assert result['success'] is True
    assert len(fake.calls) == 1
    assert fake.calls[0]['start'] is None
    assert fake.calls[0]['period'] == 'max'


def test_stock_empty_db_fetches_full_period(db_session, stock):
    fake = FakeOrchestrator(series_start=TODAY - timedelta(days=30))
    service = _make_historical_service(db_session, fake)

    result = service.load_and_save_historical_prices(stock.id, period='1mo')

    assert result['success'] is True
    assert len(fake.calls) == 1
    assert fake.calls[0]['start'] is None
    assert fake.calls[0]['period'] == '1mo'


def test_update_recent_prices_delegates_to_incremental_fetch(db_session, stock):
    _seed_stock_prices(db_session, stock.id)
    fake = FakeOrchestrator(series_start=STORED_START - timedelta(days=365))
    service = _make_historical_service(db_session, fake)

    result = service.update_recent_prices(stock.id, days=7)

    assert result['success'] is True
    assert len(fake.calls) == 1
    assert fake.calls[0]['start'] == (STORED_END - timedelta(days=7)).isoformat()
