import os
from unittest.mock import Mock

os.environ["DATABASE_URL"] = "sqlite:///./phase_a_test.db"
os.environ["ENABLE_SCHEDULER"] = "false"

import pytest
from fastapi.testclient import TestClient

from backend.app import database
from backend.app import main
from backend.app.services import portfolio_bootstrap, scheduler


@pytest.mark.parametrize("enabled", [False, True])
def test_scheduler_lifecycle_obeys_owner_setting(monkeypatch, enabled):
    session = Mock()
    monkeypatch.setattr(database, "SessionLocal", lambda: session)
    monkeypatch.setattr(
        portfolio_bootstrap, "ensure_default_portfolio", lambda db: None
    )
    start_scheduler = Mock()
    stop_scheduler = Mock()
    monkeypatch.setattr(scheduler, "start_scheduler", start_scheduler)
    monkeypatch.setattr(scheduler, "stop_scheduler", stop_scheduler)
    monkeypatch.setattr(main.settings, "enable_scheduler", enabled)

    with TestClient(main.app):
        pass

    if enabled:
        start_scheduler.assert_called_once_with(interval_minutes=15)
        stop_scheduler.assert_called_once_with()
    else:
        start_scheduler.assert_not_called()
        stop_scheduler.assert_not_called()
    session.close.assert_called_once_with()
