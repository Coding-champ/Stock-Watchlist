# Backend-Tests

## Standardläufe

Vom Repository-Root aus:

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\ruff.exe check backend tests\api tests\unit
```

Die CI startet dafür PostgreSQL 16 und setzt `TEST_DATABASE_URL` auf eine
dedizierte Testdatenbank mit dem Suffix `_test`. Lokal muss dieselbe Variable
explizit auf eine Testdatenbank zeigen, zum Beispiel:

```powershell
$env:TEST_DATABASE_URL = "postgresql://postgres:postgres@localhost:5432/stock_watchlist_test"
.\.venv\Scripts\python.exe -m pytest
```

Die API-Fixtures weisen Datenbanknamen ohne `_test` zurück. Ohne erreichbaren
PostgreSQL-Testserver schlagen die API-Tests fehl; sie werden nicht übersprungen.
Die Suite initialisiert und bereinigt ihr Schema selbst. Verwenden Sie dafür
keine Entwicklungs- oder Produktionsdatenbank.

Nur Unit-Tests ohne PostgreSQL:

```powershell
.\.venv\Scripts\python.exe -m pytest tests\unit
```

`pyproject.toml` (`[tool.pytest.ini_options]`) legt `tests/api` und `tests/unit` als aktive Testpfade fest. Die älteren
manuellen Server-/Debug-Skripte direkt unter `tests/` gehören nicht zur
automatischen Collection.

## Manueller Performance-Benchmark

Der Benchmark verwendet `psutil` und misst Laufzeit-/Speicherverhalten, das
maschinenabhängig ist. Er ist deshalb kein CI-Test und wird separat gestartet.
Für diesen optionalen Lauf muss `psutil` separat installiert sein:

```powershell
.\.venv\Scripts\python.exe tools\debug\performance_metrics.py
```

## Neue Tests

- Automatisierte API-Tests gehören nach `tests/api` und verwenden die zentralen
  PostgreSQL-Fixtures.
- Automatisierte Unit-Tests gehören nach `tests/unit`.
- Tests dürfen keine Live-yfinance- oder sonstigen externen Netzaufrufe benötigen.
- Ruff-Ziele und pytest-Testpfade müssen mit der CI-Konfiguration konsistent bleiben.
