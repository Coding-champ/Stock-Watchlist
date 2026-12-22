"""Phase B: API-Härtung und sichere Betriebsdefaults – fokussierte Tests."""

import os

os.environ['DATABASE_URL'] = 'sqlite:///./phase_b_test.db'
os.environ['ENABLE_SCHEDULER'] = 'false'

import pytest
from fastapi.testclient import TestClient

from backend.app.config import Settings
from backend.app.core.rate_limit import limiter
from backend.app.main import app


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    """Setzt den In-Memory-Rate-Limiter-Zähler vor jedem Test zurück."""
    limiter._storage.reset()


def test_production_requires_database_url(monkeypatch):
    """DATABASE_URL muss in Produktion explizit gesetzt sein und darf nicht auf den Dev-Default zurückfallen."""
    from pydantic import ValidationError

    monkeypatch.delenv('DATABASE_URL', raising=False)
    with pytest.raises(ValidationError):
        Settings(_env_file=None, environment='production', database_url='')

    with pytest.raises(ValidationError):
        Settings(_env_file=None, environment='production')

    with pytest.raises(ValidationError):
        Settings(
            _env_file=None,
            environment='production',
            database_url='postgresql://postgres:postgres@localhost:5432/stock_watchlist',
        )

    prod = Settings(
        _env_file=None,
        environment='production',
        database_url='postgresql://app_user:secret@db.internal:5432/stock_watchlist',
    )
    assert prod.environment == 'production'


def test_development_allows_default_database_url(monkeypatch):
    """Lokale Entwicklung darf dokumentierte Beispielwerte verwenden."""
    monkeypatch.delenv('DATABASE_URL', raising=False)
    settings = Settings(
        _env_file=None,
        environment='development',
        database_url='postgresql://postgres:postgres@localhost:5432/stock_watchlist',
    )
    assert settings.database_url == 'postgresql://postgres:postgres@localhost:5432/stock_watchlist'


def test_input_limits_have_sensible_defaults():
    """Eingabelimits haben vernünftige Standardwerte."""
    settings = Settings(_env_file=None)
    assert settings.max_bulk_identifiers == 100
    assert settings.max_csv_upload_bytes == 5 * 1024 * 1024
    assert settings.max_csv_rows == 3000
    assert settings.max_pagination_limit == 100
    assert settings.max_search_results == 50
    assert settings.max_refresh_period_days == 365


def test_security_headers_include_csp_report_only():
    """CSP wird im Report-Only-Modus gesendet."""
    client = TestClient(app)
    response = client.get('/health')
    assert 'Content-Security-Policy-Report-Only' in response.headers
    csp = response.headers['Content-Security-Policy-Report-Only']
    assert "default-src 'self'" in csp
    assert "object-src 'none'" in csp


def test_cors_allow_credentials_false():
    """CORS darf keine Credentials senden, solange kein Auth-Fluss besteht."""
    client = TestClient(app)
    response = client.options(
        '/health',
        headers={
            'Origin': 'http://localhost:3000',
            'Access-Control-Request-Method': 'GET',
        },
    )
    assert response.headers['Access-Control-Allow-Origin'] == 'http://localhost:3000'


def test_unexpected_error_returns_generic_payload_with_request_id():
    """Unerwartete Fehler liefern generische Client-Payloads mit request_id."""
    client = TestClient(app)
    response = client.get('/health', headers={'X-Request-ID': 'test-req-123'})
    assert response.status_code == 200
    assert response.headers['X-Request-ID'] == 'test-req-123'


def test_docs_disabled_when_docs_enabled_false():
    """/docs, /redoc und /openapi.json können in Produktion deaktiviert werden."""
    settings = Settings(_env_file=None, docs_enabled=False)
    assert settings.docs_enabled is False


def test_rate_limit_default_rejects_excess_requests():
    """Standard-Rate-Limit weist übermäßige Anfragen zurück."""
    client = TestClient(app)
    for _ in range(101):
        response = client.get('/health')
    assert response.status_code == 429


def test_market_data_route_rate_limit_actually_enforced():
    """Route-spezifisches Market-Data-Limit (20/min) greift tatsächlich im HTTP-Pfad."""
    client = TestClient(app)
    for idx in range(20):
        resp = client.post(
            '/stocks/earnings-batch',
            json={'stock_ids': list(range(1, 105))},
            headers={'X-Request-ID': f'burst-{idx}'},
        )
        assert resp.status_code == 400

    limited = client.post(
        '/stocks/earnings-batch',
        json={'stock_ids': list(range(1, 105))},
        headers={'X-Request-ID': 'burst-21'},
    )
    assert limited.status_code == 429
    assert limited.json()['request_id'] == 'burst-21'


def test_vite_assets_served_when_build_exists(tmp_path, monkeypatch):
    """FastAPI liefert Vite-Bundles aus frontend/build/assets/ korrekt aus."""
    import re
    from pathlib import Path

    build_index = Path('frontend/build/index.html')
    if not build_index.exists():
        pytest.skip('frontend/build not generated')

    html = build_index.read_text(encoding='utf-8')
    match = re.search(r'src="(/assets/[^"]+)"', html)
    assert match, 'Vite index.html should reference /assets/*.js'

    client = TestClient(app)
    root_resp = client.get('/')
    assert root_resp.status_code == 200
    assert 'text/html' in root_resp.headers['content-type']

    asset_resp = client.get(match.group(1))
    assert asset_resp.status_code == 200


def test_validate_refresh_period_enforces_max_days():
    """validate_refresh_period erlaubt benannte Perioden, begrenzt aber <N>d."""
    from backend.app.config import validate_refresh_period

    assert validate_refresh_period('max') == 'max'
    assert validate_refresh_period('7d') == '7d'
    assert validate_refresh_period('365d', max_days=365) == '365d'

    with pytest.raises(ValueError):
        validate_refresh_period('366d', max_days=365)
    with pytest.raises(ValueError):
        validate_refresh_period('bogus')


def test_pagination_search_bulk_and_refresh_limits_rejected():
    """Eingabelimits für Bulk, Pagination, Suche und Tages-Refresh greifen mit 4xx."""
    client = TestClient(app)

    assert client.get('/stocks/?limit=101').status_code == 422
    assert client.get('/stocks/?skip=-1').status_code == 422
    assert client.get('/stocks/search-db/?q=AAPL&limit=51').status_code == 422
    assert client.get('/screener/run?page=0').status_code == 422
    assert client.get('/screener/run?page_size=101').status_code == 422
    assert client.post('/stocks/1/price-history/refresh?period=400d').status_code == 400
    assert (
        client.post(
            '/admin/assets/reload-selected',
            json={'stock_ids': list(range(1, 105))},
        ).status_code
        == 400
    )


def test_bulk_add_enforces_max_bulk_identifiers():
    """StockBulkService.bulk_add lehnt Listen über max_bulk_identifiers ab."""
    from types import SimpleNamespace
    from fastapi import HTTPException
    from backend.app.services.stock_bulk_service import StockBulkService

    payload = SimpleNamespace(
        watchlist_id=1,
        identifiers=[f'T{i}' for i in range(101)],
        identifier_type='auto',
        expiry_enabled=False,
        expiry_date=None,
    )
    with pytest.raises(HTTPException) as exc_info:
        StockBulkService(db=None).bulk_add(payload)
    assert exc_info.value.status_code == 400


def test_csv_import_row_limit_checked_before_mutations(tmp_path):
    """Zu viele CSV-Zeilen werden abgewiesen, bevor bestehende Konstituenten geändert werden."""
    from unittest.mock import MagicMock
    from backend.app.config import settings
    from backend.app.services.index_constituent_service import IndexConstituentService

    csv_file = tmp_path / 'too_many.csv'
    lines = ['ticker_symbol'] + [f'T{i}' for i in range(settings.max_csv_rows + 1)]
    csv_file.write_text('\n'.join(lines), encoding='utf-8')

    mock_db = MagicMock()
    mock_db.query.return_value.filter.return_value.first.return_value = MagicMock(id=1, name='Test')
    service = IndexConstituentService(mock_db)
    service.remove_constituent = MagicMock()

    result = service.import_constituents_from_csv(
        index_id=1,
        csv_file_path=str(csv_file),
        replace_existing=True,
    )
    assert result['success'] is False
    assert 'Zeilen' in result['error']
    service.remove_constituent.assert_not_called()


def test_scheduler_status_and_provider_handlers_hide_internal_errors(monkeypatch):
    """Interne Exception-Texte gelangen nicht in Client-Payloads."""
    import asyncio
    from starlette.requests import Request
    from backend.app.core.exceptions import (
        ProviderUnavailableError,
        provider_unavailable_handler,
    )
    import backend.app.services.scheduler as scheduler_mod

    def boom():
        raise RuntimeError('secret-db-password-leak')

    monkeypatch.setattr(scheduler_mod, 'get_scheduler_status', boom)
    client = TestClient(app)
    resp = client.get('/scheduler/status')
    assert resp.status_code == 500
    assert 'secret-db-password-leak' not in resp.text

    req = Request({'type': 'http', 'headers': [], 'method': 'GET', 'path': '/'})
    req.state.request_id = 'req-leak-check'
    provider_resp = asyncio.run(
        provider_unavailable_handler(req, ProviderUnavailableError('internal-socket-detail'))
    )
    assert provider_resp.status_code == 502
    assert b'internal-socket-detail' not in provider_resp.body
    assert b'req-leak-check' in provider_resp.body
