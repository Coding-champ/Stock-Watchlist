import os

os.environ['DATABASE_URL'] = 'sqlite:///./phase_a_test.db'
os.environ['ENABLE_SCHEDULER'] = 'false'

from fastapi.testclient import TestClient

from backend.app.main import app
from backend.app.core.rate_limit import limiter
from backend.app.routes.indices import router as indices_router


client = TestClient(app)


def test_request_id_is_returned():
    response = client.get('/health', headers={'X-Request-ID': 'phase-a-test'})

    assert response.status_code == 200
    assert response.headers['X-Request-ID'] == 'phase-a-test'


def test_request_id_is_generated():
    response = client.get('/health')

    assert response.status_code == 200
    assert response.headers['X-Request-ID']


def test_security_headers_are_added():
    response = client.get('/health')

    assert response.headers['X-Content-Type-Options'] == 'nosniff'
    assert response.headers['X-Frame-Options'] == 'DENY'
    assert response.headers['Referrer-Policy'] == 'strict-origin-when-cross-origin'
    assert 'geolocation=()' in response.headers['Permissions-Policy']


def test_cors_uses_explicit_allowed_origin():
    response = client.options(
        '/health',
        headers={
            'Origin': 'http://localhost:3000',
            'Access-Control-Request-Method': 'GET',
        },
    )

    assert response.headers['Access-Control-Allow-Origin'] == 'http://localhost:3000'


def test_default_rate_limit_rejects_excess_requests():
    for _ in range(101):
        response = client.get('/health')

    assert response.status_code == 429


def test_index_weight_recalculation_has_market_data_rate_limit():
    route = next(
        route
        for route in indices_router.routes
        if getattr(route, 'path', None)
        == '/indices/{ticker_symbol}/constituents/recalculate-weights'
    )
    assert route.methods == {'POST'}
    assert 'backend.app.routes.indices.recalculate_weights' in limiter._route_limits


def test_nocache_headers_applied_to_settings_endpoints():
    response = client.get('/settings/themes')

    assert response.status_code == 200
    assert response.headers['Cache-Control'] == 'no-store, no-cache, must-revalidate, max-age=0'
    assert response.headers['Pragma'] == 'no-cache'
    assert response.headers['Expires'] == '0'
