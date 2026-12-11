# Backlog

## Backend-Deprecation-Warnungen bereinigen

**Priorität: Mittel** – Die vollständige Backend-Testsuite besteht (68 Tests), meldet aber 231 Deprecation-Warnungen. Das sind überwiegend wiederholte Ausgaben derselben Warnungen, keine 231 verschiedenen Fehler.

- Projektcode modernisieren:
  - `datetime.utcnow()` auf zeitzonenbewusste UTC-Zeitwerte umstellen.
  - SQLAlchemy-Import von `declarative_base()` auf `sqlalchemy.orm` aktualisieren.
  - Klassenbasierte Pydantic-`Config` durch `ConfigDict` ersetzen.
  - FastAPI-`@app.on_event`-Handler in einen Lifespan-Handler migrieren.
- Abhängigkeiten prüfen und kompatibel aktualisieren bzw. Upstream-Lösungen abwarten:
  - Starlette-TestClient meldet die `httpx`-Integration als veraltet und empfiehlt `httpx2`.
  - `slowapi` nutzt `asyncio.iscoroutinefunction`, das laut Warnung in Python 3.16 entfernt wird.
  - Pandas/NumPy meldet eine veraltete generische Einheit für Zeitdeltas.
- Nach der Bereinigung die Backend-Tests unter Python 3.14 erneut ausführen und die Warnungen prüfen.

