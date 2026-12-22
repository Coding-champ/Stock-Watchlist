from __future__ import annotations

import logging
import random
import threading
import time
from concurrent.futures import ThreadPoolExecutor, TimeoutError
from enum import Enum
from typing import Callable, TypeVar

from backend.app.core.exceptions import ProviderTimeoutError, ProviderUnavailableError


logger = logging.getLogger(__name__)

T = TypeVar('T')


class CircuitState(str, Enum):
    CLOSED = 'CLOSED'
    OPEN = 'OPEN'
    HALF_OPEN = 'HALF_OPEN'


class CircuitBreaker:
    def __init__(self, failure_threshold: int = 5, recovery_seconds: float = 30.0):
        self.failure_threshold = failure_threshold
        self.recovery_seconds = recovery_seconds
        self.state = CircuitState.CLOSED
        self.failure_count = 0
        self.opened_at = 0.0
        self._probe_in_flight = False
        self._lock = threading.Lock()

    def allow_request(self) -> bool:
        with self._lock:
            if self.state == CircuitState.OPEN:
                if time.monotonic() - self.opened_at >= self.recovery_seconds:
                    self.state = CircuitState.HALF_OPEN
                    self._probe_in_flight = True
                    logger.warning(
                        'Circuit breaker half-open: allowing probe request after %.0fs cooldown',
                        self.recovery_seconds,
                    )
                    return True
                return False
            if self.state == CircuitState.HALF_OPEN:
                if self._probe_in_flight:
                    return False
                self._probe_in_flight = True
                return True
            return True

    def record_success(self) -> None:
        with self._lock:
            self.failure_count = 0
            self._probe_in_flight = False
            if self.state != CircuitState.OPEN:
                if self.state == CircuitState.HALF_OPEN:
                    logger.info('Circuit breaker closed after successful probe request')
                self.state = CircuitState.CLOSED

    def record_failure(self) -> None:
        with self._lock:
            self.failure_count += 1
            self._probe_in_flight = False
            if self.state == CircuitState.HALF_OPEN:
                self._open_locked()
            elif self.state == CircuitState.CLOSED and self.failure_count >= self.failure_threshold:
                self._open_locked()
            # Bereits OPEN: opened_at nicht aktualisieren, damit parallele
            # Fehler die Cooldown-Phase nicht endlos verlängern.

    def _open_locked(self) -> None:
        self.state = CircuitState.OPEN
        self.opened_at = time.monotonic()
        logger.warning(
            'Circuit breaker opened after %s consecutive failures (threshold=%s, recovery=%.0fs)',
            self.failure_count,
            self.failure_threshold,
            self.recovery_seconds,
        )


class ResilientCallExecutor:
    def __init__(
        self,
        timeout_seconds: float = 15.0,
        retries: int = 2,
        backoff_seconds: float = 0.25,
        circuit_breaker: CircuitBreaker | None = None,
    ):
        self.timeout_seconds = timeout_seconds
        self.retries = retries
        self.backoff_seconds = backoff_seconds
        self.circuit_breaker = circuit_breaker or CircuitBreaker()

    def call(self, operation: Callable[[], T]) -> T:
        if not self.circuit_breaker.allow_request():
            raise ProviderUnavailableError('Market data circuit breaker is open')

        last_error: Exception | None = None
        for attempt in range(self.retries + 1):
            pool = ThreadPoolExecutor(max_workers=1)
            try:
                future = pool.submit(operation)
                try:
                    result = future.result(timeout=self.timeout_seconds)
                except TimeoutError as exc:
                    future.cancel()
                    raise ProviderTimeoutError('Market data provider timed out') from exc
            except ProviderTimeoutError as exc:
                last_error = exc
            except Exception as exc:
                last_error = exc
            else:
                self.circuit_breaker.record_success()
                return result
            finally:
                pool.shutdown(wait=False, cancel_futures=True)

            if attempt < self.retries:
                delay = self.backoff_seconds * (2**attempt)
                delay *= 0.75 + random.random() * 0.5
                time.sleep(delay)

        # Nur ein Fehler pro logischem Aufruf zählen, nicht pro Retry-Versuch.
        self.circuit_breaker.record_failure()
        if isinstance(last_error, ProviderTimeoutError):
            raise last_error
        raise ProviderUnavailableError(
            str(last_error) or 'Market data provider is unavailable'
        ) from last_error
