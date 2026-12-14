"""
Simple in-memory cache for calculated metrics, chart data, indicators, and comparisons
"""

from collections import OrderedDict
from threading import RLock
from time import monotonic
from typing import Optional, Any, Tuple
import logging

logger = logging.getLogger(__name__)

class SimpleCache:
    def __init__(self, max_size: int = 1000):
        if max_size < 1:
            raise ValueError("max_size must be greater than zero")
        self._cache: OrderedDict[str, Tuple[Any, float]] = OrderedDict()
        self._max_size = max_size
        self._lock = RLock()

    def _remove_expired(self, now: float) -> None:
        expired_keys = [
            key for key, (_, expire_time) in self._cache.items()
            if expire_time <= now
        ]
        for key in expired_keys:
            del self._cache[key]

    def set(self, key: str, value: Any, ttl: int = 1800):
        with self._lock:
            now = monotonic()
            self._remove_expired(now)
            expire_time = now + ttl
            if expire_time <= now:
                self._cache.pop(key, None)
                return
            self._cache[key] = (value, expire_time)
            self._cache.move_to_end(key)
            while len(self._cache) > self._max_size:
                self._cache.popitem(last=False)

    def get(self, key: str) -> Optional[Any]:
        with self._lock:
            self._remove_expired(monotonic())
            entry = self._cache.get(key)
            if entry is None:
                return None
            self._cache.move_to_end(key)
            return entry[0]

    def delete_prefix(self, prefix: str) -> int:
        with self._lock:
            matching_keys = [key for key in self._cache if key.startswith(prefix)]
            for key in matching_keys:
                del self._cache[key]
            return len(matching_keys)

cache_service = SimpleCache()

# Chart/Indicator/Comparison cache helpers

def get_chart_cache_key(ticker: str, period: str, interval: str, include_earnings: bool = False) -> str:
    return f"chart:{ticker}:{period}:{interval}:earnings={int(include_earnings)}"

def get_indicators_cache_key(ticker: str, period: str, indicators: str) -> str:
    return f"indicators:{ticker}:{period}:{indicators}"

def get_comparison_cache_key(tickers: list, period: str) -> str:
    tickers_str = ",".join(sorted(tickers))
    return f"comparison:{tickers_str}:{period}"

def cache_chart_data(
    ticker: str,
    period: str,
    interval: str,
    data: Any,
    ttl: int = 1800,
    include_earnings: bool = False
):
    cache_key = get_chart_cache_key(ticker, period, interval, include_earnings)
    cache_service.set(cache_key, data, ttl=ttl)

def get_cached_chart_data(
    ticker: str,
    period: str,
    interval: str,
    include_earnings: bool = False
) -> Optional[Any]:
    cache_key = get_chart_cache_key(ticker, period, interval, include_earnings)
    return cache_service.get(cache_key)

def cache_indicators(ticker: str, period: str, indicators: list, data: Any, ttl: int = 1800):
    indicators_str = ",".join(sorted(indicators))
    cache_key = get_indicators_cache_key(ticker, period, indicators_str)
    cache_service.set(cache_key, data, ttl=ttl)

def get_cached_indicators(ticker: str, period: str, indicators: list) -> Optional[Any]:
    indicators_str = ",".join(sorted(indicators))
    cache_key = get_indicators_cache_key(ticker, period, indicators_str)
    return cache_service.get(cache_key)

def cache_comparison_data(tickers: list, period: str, data: Any, ttl: int = 1800):
    cache_key = get_comparison_cache_key(tickers, period)
    cache_service.set(cache_key, data, ttl=ttl)

def get_cached_comparison_data(tickers: list, period: str) -> Optional[Any]:
    cache_key = get_comparison_cache_key(tickers, period)
    return cache_service.get(cache_key)

def invalidate_chart_cache(ticker: str):
    removed = cache_service.delete_prefix(f"chart:{ticker}:")
    logger.info("Invalidated %s chart cache entries for %s", removed, ticker)
