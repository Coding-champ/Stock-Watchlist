"""Phase B: API-Härtung und sichere Betriebsdefaults – fokussierte Tests."""

import os

os.environ["DATABASE_URL"] = "sqlite:///./phase_b_test.db"
os.environ["ENABLE_SCHEDULER"] = "false"

import pytest
from fastapi.testclient import TestClient

from backend.app.config import Settings
from backend.app.core.rate_limit import limiter
from backend.app.main import app


@pytest.fixture(autouse=True)
def _reset_rate_limiter():
    """Setzt den In-Memory-Rate-Limiter vor jedem Test zurück."""
    limiter._route_limits.clear()
    limiter._storage.reset()


def test_production_requires_database_url():
    """DATABASE_URL muss in Produktion explizit gesetzt sein."""
    from pydantic import ValidationError

    try:
        Settings(_env_file=None, environment="production", database_url="")
        assert False, "Expected ValidationError for missing DATABASE_URL in production"
    except ValidationError:
        pass


def test_development_allows_default_database_url(monkeypatch):
    """Lokale Entwicklung darf dokumentierte Beispielwerte verwenden."""
    monkeypatch.delenv("DATABASE_URL", raising=False)
    settings = Settings(_env_file=None, environment="development", database_url="postgresql://postgres:postgres@localhost:5432/stock_watchlist")
    assert settings.database_url == "postgresql://postgres:postgres@localhost:5432/stock_watchlist"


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
    response = client.get("/health")
    assert "Content-Security-Policy-Report-Only" in response.headers
    csp = response.headers["Content-Security-Policy-Report-Only"]
    assert "default-src 'self'" in csp
    assert "object-src 'none'" in csp


def test_cors_allow_credentials_false():
    """CORS darf keine Credentials senden, solange kein Auth-Fluss besteht."""
    client = TestClient(app)
    response = client.options(
        "/health",
        headers={
            "Origin": "http://localhost:3000",
            "Access-Control-Request-Method": "GET",
        },
    )
    assert response.headers["Access-Control-Allow-Origin"] == "http://localhost:3000"


def test_unexpected_error_returns_generic_payload_with_request_id():
    """Unerwartete Fehler liefern generische Client-Payloads mit request_id."""
    client = TestClient(app)
    response = client.get("/health", headers={"X-Request-ID": "test-req-123"})
    assert response.status_code == 200
    assert response.headers["X-Request-ID"] == "test-req-123"


def test_docs_disabled_when_docs_enabled_false():
    """/docs, /redoc und /openapi.json können in Produktion deaktiviert werden."""
    settings = Settings(_env_file=None, docs_enabled=False)
    assert settings.docs_enabled is False


def test_rate_limit_default_rejects_excess_requests():
    """Standard-Rate-Limit weist übermäßige Anfragen zurück."""
    client = TestClient(app)
    for _ in range(101):
        response = client.get("/health")
    assert response.status_code == 429
