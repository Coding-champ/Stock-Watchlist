import backend.app.services.in_memory_cache as in_memory_cache
from backend.app.services.in_memory_cache import SimpleCache


def test_cache_removes_expired_entries_before_capacity_eviction(monkeypatch):
    now = [0.0]
    monkeypatch.setattr(in_memory_cache, "monotonic", lambda: now[0])
    cache = SimpleCache(max_size=1)

    cache.set("expired", "old", ttl=5)
    now[0] = 5.0
    cache.set("current", "new")

    assert cache.get("expired") is None
    assert cache.get("current") == "new"


def test_cache_evicts_least_recently_used_entry_at_capacity():
    cache = SimpleCache(max_size=2)
    cache.set("first", 1)
    cache.set("second", 2)

    assert cache.get("first") == 1
    cache.set("third", 3)

    assert cache.get("first") == 1
    assert cache.get("second") is None
    assert cache.get("third") == 3


def test_zero_ttl_does_not_evict_a_live_entry():
    cache = SimpleCache(max_size=1)
    cache.set("live", "value")

    cache.set("immediately-expired", "old", ttl=0)

    assert cache.get("immediately-expired") is None
    assert cache.get("live") == "value"


def test_invalidate_chart_cache_removes_only_ticker_chart_entries(monkeypatch):
    cache = SimpleCache()
    monkeypatch.setattr(in_memory_cache, "cache_service", cache)
    cache.set("chart:AAA:1y:1d:earnings=0", "daily")
    cache.set("chart:AAA:5y:1wk:earnings=1", "weekly")
    cache.set("chart:AAAA:1y:1d:earnings=0", "other ticker")
    cache.set("indicators:AAA:1y:rsi", "indicator")

    in_memory_cache.invalidate_chart_cache("AAA")

    assert cache.get("chart:AAA:1y:1d:earnings=0") is None
    assert cache.get("chart:AAA:5y:1wk:earnings=1") is None
    assert cache.get("chart:AAAA:1y:1d:earnings=0") == "other ticker"
    assert cache.get("indicators:AAA:1y:rsi") == "indicator"
