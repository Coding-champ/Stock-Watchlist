"""Fixtures for API tests against a real Postgres database.

Every test runs inside a transaction that is rolled back afterwards, so service
code may call ``commit()`` freely. Outbound network access (yfinance) is
blocked; tests that need market data patch the service function they use.
"""

import os
import socket
from datetime import datetime, timedelta
from urllib.parse import urlsplit

import pytest

TEST_DATABASE_URL = os.environ.get('TEST_DATABASE_URL')
if not TEST_DATABASE_URL:
    raise RuntimeError('TEST_DATABASE_URL must point to a dedicated PostgreSQL test database.')
database_name = urlsplit(TEST_DATABASE_URL).path.rstrip('/').rsplit('/', 1)[-1]
if not database_name.endswith('_test'):
    raise RuntimeError("Refusing to run tests unless the database name ends with '_test'.")

# Must be set before the app is imported: Settings reads DATABASE_URL on import.
os.environ['DATABASE_URL'] = TEST_DATABASE_URL
os.environ['ENABLE_SCHEDULER'] = 'false'

from alembic import command  # noqa: E402
from alembic.config import Config  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402
from sqlalchemy import text  # noqa: E402
from sqlalchemy.orm import Session  # noqa: E402

from backend.app.database import Base, engine, get_db  # noqa: E402
from backend.app.main import app  # noqa: E402
from backend.app import models  # noqa: E402

_LOCAL_HOSTS = {'localhost', '127.0.0.1', '::1'}
_real_connect = socket.socket.connect


def _guarded_connect(sock, address):
    host = address[0] if isinstance(address, tuple) else address
    if isinstance(host, str) and host not in _LOCAL_HOSTS and not host.startswith('/'):
        raise RuntimeError(f'Network access is disabled in tests (attempted: {address})')
    return _real_connect(sock, address)


@pytest.fixture(autouse=True)
def _block_network(monkeypatch):
    monkeypatch.setattr(socket.socket, 'connect', _guarded_connect)


def _alembic_config() -> Config:
    """Erstellt eine Alembic-Konfiguration für die isolierte Testdatenbank."""
    cfg = Config('alembic.ini')
    cfg.set_main_option('sqlalchemy.url', TEST_DATABASE_URL.replace('%', '%%'))
    return cfg


@pytest.fixture(scope='session', autouse=True)
def _schema():
    cfg = _alembic_config()
    Base.metadata.drop_all(bind=engine)
    with engine.begin() as conn:
        conn.execute(text('DROP TABLE IF EXISTS alembic_version'))
        conn.execute(text('DROP TYPE IF EXISTS assettype CASCADE'))
    command.upgrade(cfg, 'head')
    yield
    command.downgrade(cfg, 'base')
    with engine.begin() as conn:
        conn.execute(text('DROP TABLE IF EXISTS alembic_version'))


@pytest.fixture
def db_session():
    connection = engine.connect()
    transaction = connection.begin()
    session = Session(bind=connection, join_transaction_mode='create_savepoint')
    try:
        yield session
    finally:
        session.close()
        transaction.rollback()
        connection.close()


@pytest.fixture
def client(db_session):
    def _override_get_db():
        yield db_session

    app.dependency_overrides[get_db] = _override_get_db
    try:
        yield TestClient(app)
    finally:
        app.dependency_overrides.clear()


@pytest.fixture
def make_watchlist(db_session):
    def _make(name='Test Watchlist', description=None):
        watchlist = models.Watchlist(name=name, description=description)
        db_session.add(watchlist)
        db_session.flush()
        return watchlist

    return _make


@pytest.fixture
def make_stock(db_session):
    def _make(ticker='AAPL', name=None, watchlist=None, position=0, **fields):
        stock = models.Stock(ticker_symbol=ticker, name=name or f'{ticker} Inc.', **fields)
        db_session.add(stock)
        db_session.flush()
        if watchlist is not None:
            db_session.add(
                models.StockInWatchlist(
                    watchlist_id=watchlist.id,
                    stock_id=stock.id,
                    position=position,
                    observation_reasons=[],
                )
            )
            db_session.flush()
        return stock

    return _make


@pytest.fixture
def add_prices(db_session):
    def _add(stock, closes_by_date):
        for day, close in closes_by_date.items():
            db_session.add(models.StockPriceData(stock_id=stock.id, date=day, close=close))
        db_session.flush()

    return _add


@pytest.fixture
def add_extended_cache(db_session):
    def _add(stock, extended_data):
        db_session.add(
            models.ExtendedStockDataCache(
                stock_id=stock.id,
                extended_data=extended_data,
                expires_at=datetime.utcnow() + timedelta(hours=12),
            )
        )
        db_session.flush()

    return _add
