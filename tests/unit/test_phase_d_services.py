import pytest
from fastapi import HTTPException

from backend.app.services.stock_bulk_service import StockBulkService
from backend.app.services.stock_performance_service import StockPerformanceService


class EmptyQuery:
    def all(self):
        return []

    def scalars(self):
        return self

    def first(self):
        return None


class EmptyDb:
    def query(self, _model):
        return EmptyQuery()

    def execute(self, stmt):
        return EmptyQuery()


def test_stock_performance_service_returns_empty_page():
    result = StockPerformanceService(EmptyDb()).list_performance()

    assert result == {'items': [], 'total': 0, 'page': 1, 'limit': 24}


def test_stock_bulk_service_rejects_empty_identifiers():
    class Payload:
        identifiers = []

    with pytest.raises(HTTPException) as exc_info:
        StockBulkService(EmptyDb()).bulk_add(Payload())

    assert exc_info.value.status_code == 400
