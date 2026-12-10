# Priorität 2 – Backend-Modularisierung, API-Zentrale (Multi-Asset-Orchestrator) & Betriebshärtung

Dieses Vorhaben setzt Priorität 2 des [CODE_REVIEW_2026-12-02_Gemini_Hydrogen.md](../code_reviews/CODE_REVIEW_2026-12-02_Gemini_Hydrogen.md) für das produktive **FastAPI-/SQLAlchemy-/PostgreSQL-Backend** um und verankert gleichzeitig eine zentrale, erweiterbare **API-Zentrale (`MarketDataOrchestrator`)**. Damit werden gewachsene Backend-Monolithen (`routes/stocks.py`, `calculated_metrics_service.py`, `alert_service.py`, `yfinance/price_data.py`) in fokussierte Module zerlegt, zentrale Resilienz- und Sicherheitsstandards (`main.py`, CORS, Rate-Limiting, Security-Header, strukturiertes JSON-Logging, globale Error-Handler, Alembic-Migrationen) etabliert und alle Marktdaten-Aufrufe so abstrahiert, dass künftige Asset-Typen wie Kryptowährungen (z. B. CoinGecko/Binance) ohne erneuten Umbau von `AssetPriceService` oder Domain-Services ergänzt werden können.

## User Review & Critical Decisions

> [!IMPORTANT] Die folgenden im Dialog geklärten Entscheidungen steuern die Umsetzung und grenzen den Umfang verbindlich ab.

* **Umfang der API-Zentrale / Orchestrator (bestätigt):** Aufbau des **Orchestrator-Kerns (`MarketDataOrchestrator` + `ProviderRegistry` nach `AssetType`)**, Anbindung des ersten Providers (`YFinanceProvider`) sowie Umstellung von `AssetPriceService` und der zentralen `yfinance`-Aufrufer auf die API-Zentrale – **ohne** vorzeitigen Umbau von Krypto-UI oder Watchlist-/Portfolio-Datenmodellen.
* **Router- & Service-Modularisierung (bestätigt):** Vollständige Entflechtung von `backend/app/routes/stocks.py` (2.463 Zeilen nach Prio-1-Bereinigung) in thematische Sub-Router, Auslagerung verbliebener Inline-Logik (inkl. `get_index_sector_breakdown` in `backend/app/routes/indices.py`) in Services sowie Zerlegung von `calculated_metrics_service.py` (1.693 Zeilen), `alert_service.py` (955 Zeilen) und `yfinance/price_data.py` (924 Zeilen) in fokussierte Einzelmodule.
* **Betrieb, Rate-Limiting & Logging (bestätigt):** Pragmatisches Single-Instance-Setup mit `pydantic-settings`-Konfiguration, korrigiertem CORS, Request-ID-Middleware + strukturiertem JSON-Logging, In-Memory-Rate-Limiting (`slowapi` / Token-Bucket), Security-Headern sowie globalen `@app.exception_handler`-Hooks.
* **Datenbank-Migrationen (bestätigt):** Einrichtung eines echten **`alembic/`-Migrations-Setups** (`alembic.ini` und `alembic==1.12.1` sind bereits vorhanden) inklusive Baseline auf Basis des aktuellen Schemas; Entfernung von `Base.metadata.create_all(bind=engine)` aus dem Modul-Importpfad von `backend/app/main.py`.

---

## 1. Overview & Core Concept

* **Was wird erreicht:**
  * **API-Zentrale (`backend/app/services/market_data/`):** Eine einzige koordinierende Schnittstelle für externe Marktdaten, die Anfragen anhand von `AssetType` (`STOCK`, `INDEX`, `ETF`, `BOND`, `CRYPTO`) und Fähigkeiten (Quote, History, Intraday, Search, Fundamentals, Calendar/Analyst) an registrierte Provider routet und Timeouts, Retries mit Backoff, Circuit-Breaker sowie Provider-Rate-Limits zentral durchsetzt.
  * **Schlanke HTTP-Router:** `backend/app/routes/stocks.py` wird in kohärente Sub-Router unter `/stocks` aufgeteilt; jede Route validiert Eingaben, delegiert an genau einen Domain-Service und liefert ein typisiertes Schema zurück. `indices.py` delegiert `sector-breakdown` sauber an `IndexService`.
  * **Wartbare Domain-Services:** `calculated_metrics_service.py`, `alert_service.py` und `yfinance/price_data.py` werden in kleine, isoliert testbare Pakete/Module mit abwärtskompatiblen Re-Exports zerlegt.
  * **Produktionsreifes Runtime- & Migrationsfundament:** Einheitliche Konfiguration, korrigiertes CORS-Verhalten, Schutz vor Lastspitzen auf externen Endpunkten, nachvollziehbare JSON-Logs mit Correlation-ID und versionierte Alembic-Migrationen.
* **Zielgruppe:** Entwicklerinnen und Entwickler (schnelleres Onboarding, klare Plugin-Schnittstelle für künftige Crypto-/ETF-/Bond-APIs, testbare Services ohne HTTP-/DB-Vermischung) sowie Endnutzerinnen und Endnutzer (stabilere Antworten bei API-Ausfällen durch Circuit-Breaker/Retries, konsistente Fehlerformate, unveränderte Frontend-Endpunkte).
* **Kernnutzen:** Gleichzeitige Lösung von Wartungs-, Resilienz- und Erweiterbarkeitsschulden im Backend – insbesondere schützt die Einbindung von `AssetPriceService` in den Orchestrator davor, den Multi-Asset-Layer bei Anbindung der ersten Krypto-API zweimal umbauen zu müssen.

---

## 2. Scope, Contracts & Compatibility

* **100% Rückwärtskompatibilität der HTTP-API:**
  * Sämtliche bestehenden URL-Pfade (`/stocks/...`, `/indices/...`, `/stock-data/...`, `/alerts/...`), HTTP-Methoden, Query-Parameter und Response-Schemas bleiben für das React-Frontend (inkl. der laufenden Prio-3-/Prio-4-Arbeiten) unverändert erhalten.
  * Auch bestehende Python-Importpfade (`from backend.app.services.calculated_metrics_service import ...`, `from backend.app.services.yfinance_service import ...`, `from backend.app.services.alert_service import AlertService`) bleiben über Paket-Fassaden (`__init__.py` bzw. Re-Export-Module) kompatibel, sodass existierende Tests und Caller schrittweise umgestellt werden können.
* **Abgedeckte Kernbereiche:**
  1. **API-Zentrale & Resilience-Layer:** `backend/app/services/market_data/` (`contracts.py`, `registry.py`, `resilience.py`, `orchestrator.py`, `providers/yfinance_provider.py`), Integration in `AssetPriceService`, `HistoricalPriceService`, `FundamentalDataService`, `AnalystService` und `AlertService`.
  2. **Router-Entflechtung:** Zerlegung von `backend/app/routes/stocks.py` in Sub-Router unter `backend/app/routes/stocks_subrouters/` (z. B. `crud.py`, `market_data.py`, `fundamentals_peers.py`, `analytics.py`, `watchlist_ops.py`) plus Auslagerung der Inline-Logik (`list_stocks_performance`, `get_fundamentals_timeseries`, `get_stock_peers`, `bulk_add_stocks`, `get_stock_seasonality`, `update_market_data`) und `get_index_sector_breakdown` (`indices.py`) in Services.
  3. **Service-Modularisierung:** Paketisierung von `calculated_metrics_service.py`, `alert_service.py` (inkl. Abbau doppelter Legacy- vs. `_optimized`-Methoden und konsequenter Nutzung von `alert_core.py`) sowie Verschlankung von `yfinance/price_data.py`.
  4. **Hardening & Infrastruktur:** `backend/app/config.py` (`pydantic-settings`), `backend/app/core/` (`logging.py`, `middleware.py`, `rate_limit.py`, `exceptions.py`), Überarbeitung von `backend/app/main.py` sowie Initialisierung von `alembic/` mit Baseline-Revision.
* **Explizit außerhalb von Priorität 2 (vorbereitet, nicht vorgezogen):**
  * Konkrete Anbindung eines Krypto-Providers (z. B. CoinGecko/Binance), Krypto-Watchlist-UI oder Erweiterung von `Stock`/`Holding` um Multi-Asset-Spalten bleiben einem eigenen Feature-Plan nach Priorität 2 vorbehalten.

---

## 3. Key Product Decisions & Trade-Offs

* **Entscheidung 1: Schmale API-Zentrale (`MarketDataOrchestrator`) + `YFinanceProvider` jetzt statt separatem Umbau später**
  * *Gewählter Ansatz:* Einführung eines `MarketDataProvider`-Protokolls (Capabilities: `get_quote`, `get_historical_prices`, `get_intraday_prices`, `get_extended_info`, `search`), einer `ProviderRegistry` nach `AssetType` (mit optionaler Fallback-Reihenfolge) und eines `MarketDataOrchestrator`, der zentrale Resilience-Policies (Timeout, Exponential-Backoff-Retry, Circuit-Breaker pro Provider, Provider-Rate-Budget) anwendet. `YFinanceProvider` kapselt `yfinance`, und `AssetPriceService` delegiert Datenabrufe an den Orchestrator.
  * *Warum:* Löst die im Code-Review (Abschnitt 1.4) bemängelten fehlenden Timeouts/Circuit-Breaker für externe APIs an **genau einer** Stelle und verhindert, dass `AssetPriceService` sowie `AlertService`/`HistoricalPriceService` bei der nächsten Asset-Klasse (`CRYPTO`) erneut umgeschrieben werden müssen.
  * *Verworfene Alternative:* Resilienz-Logik direkt in `yfinance/*` und `AssetPriceService` einzubauen hätte `yfinance`-Abhängigkeiten weiter zementiert und doppelten Migrationsaufwand verursacht.

* **Entscheidung 2: Routing über `AssetType` mit expliziten Provider-Fähigkeiten statt „Stock-Only“-Annahmen**
  * *Gewählter Ansatz:* Der Orchestrator arbeitet über normalisierte Datenstrukturen (OHLCV-Frames/DTOs, Quote-DTO, SearchResult-DTO) und unterscheidet Provider-Fähigkeiten (z. B. unterstützt ein Krypto-Provider Preise/Historie/Suche, aber keine Quartalsbilanzen oder Analysten-Ratings). Nicht unterstützte Capabilities liefern kontrollierte Domain-Fehler bzw. leere optionale Sektionen statt `AttributeError`.
  * *Warum:* Krypto-APIs haben völlig andere Metadaten als Aktien (keine ISIN/Bilanz/KGV, dafür 24/7-Handel und eigene Ticker-Konventionen). Fähigkeits-Checks (`supports(capability)`) verhindern starre Annahmen im Orchestrator.
  * *Verworfene Alternative:* Ein monolithisches Interface ohne Capability-Trennung hätte bei der ersten Krypto-Anbindung zu vielen `NotImplementedError`-Workarounds geführt.

* **Entscheidung 3: Sub-Router unter `backend/app/routes/stocks_subrouters/` bei stabilem `/stocks`-Präfix**
  * *Gewählter Ansatz:* `backend/app/routes/stocks.py` wird zum dünnen Aggregator-Router (`router.include_router(...)`), der spezialisierte Sub-Router (`crud`, `watchlist_ops`, `market_data`, `fundamentals_peers`, `analytics`) bündelt; gesamte Fach-, Aggregations- und DB-Batch-Logik wandert in Services (`StockPerformanceService`, `StockPeerService`, `StockBulkService`, `StockMarketUpdateService`, `FundamentalTimeseriesService`, `IndexService.get_sector_breakdown`).
  * *Warum:* Hält die einzelnen Route-Dateien unter ~250–350 Zeilen, trennt HTTP-Concerns strikt von Fachlogik und bewahrt alle bestehenden OpenAPI-Pfade sowie `main.py`-Router-Registrierungen.
  * *Verworfene Alternative:* Neue Top-Level-Präfixe einzuführen hätte Frontend-Endpunkte und bestehende API-Tests gebrochen.

* **Entscheidung 4: Abwärtskompatible Paket-Zerlegung von `calculated_metrics_service.py` & `alert_service.py`**
  * *Gewählter Ansatz:*
    * `calculated_metrics_service.py` wird in ein Paket (`calculated_metrics/`: `valuation.py`, `technical.py`, `risk.py`, `scores.py`, `chart_display.py`, `aggregator.py`) zerlegt; `calculated_metrics_service.py` re-exportiert die öffentliche API.
    * `alert_service.py` wird in ein Paket (`alerts/`: `batch_loader.py`, `evaluators_price.py`, `evaluators_technical.py`, `evaluators_fundamental.py`, `service.py`) überführt, vereinheitlicht Legacy- und `_optimized`-Prüfpfade über einen gemeinsamen Data-Context aus dem `MarketDataOrchestrator` und nutzt konsequent `alert_core.py`.
    * `yfinance/price_data.py` lagert Warmup-/Perioden-Helfer sowie Fast-/Extended-Mapping von Chart-/Intraday-Ladelogik sauber in `yfinance_provider.py` bzw. `chart_loader.py` aus.
  * *Warum:* Reduziert Dateien >900 Zeilen auf fokussierte Module, beseitigt doppelten Alert-Code und ermöglicht isolierte Unit-Tests ohne Live-`yfinance`-Calls.
  * *Verworfene Alternative:* Harte Umbenennung ohne Re-Exports würde über 20 bestehende Testdateien gleichzeitig brechen.

* **Entscheidung 5: Pragmatische Betriebshärtung & Alembic-Baseline**
  * *Gewählter Ansatz:*
    * Zentrale `Settings`-Klasse (`backend/app/config.py` via `pydantic-settings`) für `CORS_ORIGINS` (kein `["*"]` bei `allow_credentials=True`), Rate-Limit-Defaults, Provider-Timeouts, `ENABLE_SCHEDULER`, `LOG_FORMAT` (`json` | `text`) und `ENVIRONMENT`.
    * Middlewares in definierter Reihenfolge: Request-ID + Access-Logging (`X-Request-ID`), Security-Header (`X-Content-Type-Options`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy`), In-Memory-Rate-Limiting (`slowapi` auf globalen Defaults + strengeren Limits für `yfinance`/Bulk-/Refresh-Routen), sowie globale `@app.exception_handler` für `HTTPException`, `RequestValidationError`, Domain-Provider-Fehler (`502`/`503`/`504`) und unerwartete `Exception` (`500` mit `request_id`).
    * Initialisierung von `alembic/` (`env.py`, `versions/0001_baseline.py` passend zu allen Modellen und den bisherigen Skripten unter `backend/app/migrations/`), Entfernung des automatischen `Base.metadata.create_all(bind=engine)` aus `main.py` (optional nur per explizitem CLI-/Test-Setup).
  * *Warum:* Kein Redis-Betriebszwang für eine lokale/Single-Instance-Deployment-Umgebung, aber sofort produktionssichere Defaults, klare Fehlerdiagnostik per `request_id` und sauberes Schema-Lifecycle-Management für künftige Multi-Asset-Tabellen.
  * *Verworfene Alternative:* Beibehalten von `create_all` neben losen Migrationsskripten riskiert Schema-Drift bei künftigen Modell-Erweiterungen.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Ziel-Architektur (Schichten & API-Zentrale)

```
┌────────────────────────────────────────────────────────────────────────────┐
│                   FastAPI App-Shell (backend/app/main.py)                  │
│  • Settings (config.py / pydantic-settings)                                │
│  • Middleware-Kette: RequestID+JSON-Logger ─▶ SecurityHeaders ─▶ CORS      │
│  • In-Memory Rate-Limiter (slowapi: Standard + strenge Provider/Bulk-Quotas)│
│  • Globale Exception-Handler (konsistente Error-Payloads inkl. request_id) │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │
┌───────────────────────────────▼────────────────────────────────────────────┐
│                    Schlanker Route-Layer (HTTP only)                       │
│  • routes/stocks.py ─▶ stocks_subrouters/ (crud, watchlist_ops,            │
│                        market_data, fundamentals_peers, analytics)         │
│  • routes/indices.py ─▶ delegiert sector-breakdown an IndexService         │
│  • routes/stock_data.py, alerts.py, screener.py, portfolio.py, ...         │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │
┌───────────────────────────────▼────────────────────────────────────────────┐
│                  Domain-Services (modularisiert, testbar)                  │
│  • services/calculated_metrics/  (valuation, technical, risk, scores, ...) │
│  • services/alerts/              (batch_loader, evaluators_*, service)     │
│  • services/stock_*              (performance, peers, bulk, market_update) │
│  • services/asset_price_service.py (Persistenz in asset_price_data)        │
└───────────────────────────────┬────────────────────────────────────────────┘
                                │ ruft ausschließlich über Interfaces auf
┌───────────────────────────────▼────────────────────────────────────────────┐
│               API-Zentrale (backend/app/services/market_data/)             │
│                                                                            │
│  [MarketDataOrchestrator]                                                  │
│   ├─ Routing per AssetType (STOCK, INDEX, ETF, BOND, CRYPTO) & Capability  │
│   ├─ Resilience-Policy: Timeout + Retry/Backoff + CircuitBreaker           │
│   └─ Provider-Quota / Throttling + strukturiertes Provider-Telemetry-Log   │
│                                                                            │
│  [ProviderRegistry]                                                        │
│   ├─ YFinanceProvider  (STOCK, INDEX, ETF, [Fallback CRYPTO])              │
│   └─ <Künftiger CryptoProvider z. B. CoinGecko / Binance> (CRYPTO)         │
└────────────────────────────────────────────────────────────────────────────┘
```

### Aufbau der API-Zentrale (`backend/app/services/market_data/`)

* **`contracts.py`:**
  * `ProviderCapability` Enum (`PRICE_HISTORY`, `INTRADAY`, `QUOTE`, `EXTENDED_INFO`, `SEARCH`, `FUNDAMENTALS`, `ANALYST`, `CALENDAR`).
  * `MarketDataProvider` Protocol / ABC mit klaren Methodensignaturen und normalisierten Rückgabe-DTOs (`PriceSeriesResult`, `QuoteResult`, `SearchResultItem`, `ProviderHealth`).
  * Typisierte Domain-Exceptions (`ProviderUnavailableError`, `ProviderTimeoutError`, `ProviderRateLimitError`, `UnsupportedAssetCapabilityError`), die von globalen Exception-Handlern sauber auf HTTP `502`/`503`/`504`/`501` abgebildet werden.
* **`resilience.py`:**
  * Leichtgewichtiger `CircuitBreaker` (Zustände `CLOSED` → `OPEN` → `HALF_OPEN` je Provider, konfigurierbare Fehlerschwelle & Cooldown).
  * `RetryPolicy` (exponentieller Backoff + Jitter für transiente Netzwerk-/429-Fehler, keine Retries bei 404/Symbol-not-found).
  * Zentrales `Timeout`-Wrapper-Handling für synchrone Provider-Calls (z. B. via `concurrent.futures` oder Provider-Client-Timeouts).
* **`registry.py` & `orchestrator.py`:**
  * Ordnet `(AssetType, ProviderCapability)` geordneten Provider-Listen zu (Standard: `YFinanceProvider` für `STOCK`, `INDEX`, `ETF`, `BOND`, `CRYPTO`).
  * Bietet zentrale Einstiegspunkte (`fetch_history(...)`, `fetch_quote(...)`, `fetch_extended_info(...)`, `search_assets(...)`) sowie einen Health-/Status-Snapshot für `/health` bzw. `/admin`.
* **`providers/yfinance_provider.py`:**
  * Implementiert `MarketDataProvider` und bündelt die bereinigte `yfinance`-Logik (inkl. der schrittweisen Überführung von `yfinance/price_data.py`).
  * `AssetPriceService.load_and_save_price_data(...)` nutzt künftig den `MarketDataOrchestrator` statt `yf.Ticker(...)` direkt.

### Umsetzungsphasen (geordnete Arbeitspakete)

1. **Phase A – Fundamente: Konfiguration, Logging, Security & Alembic-Baseline**
   * `backend/app/config.py` (`Settings` mit `pydantic-settings`) anlegen; `.env`-Beispielwerte dokumentieren (`CORS_ORIGINS`, `RATE_LIMIT_DEFAULT`, `RATE_LIMIT_MARKET_DATA`, `LOG_FORMAT`, `ENABLE_SCHEDULER`).
   * `backend/app/core/logging.py` (JSON-Formatter + `contextvars` für `request_id`), `backend/app/core/middleware.py` (`RequestIdLoggingMiddleware`, `SecurityHeadersMiddleware`), `backend/app/core/exceptions.py` (globale Handler für `HTTPException`, `RequestValidationError`, Provider-Errors, `Exception`) und `backend/app/core/rate_limit.py` (`slowapi` Limiter mit In-Memory-Storage) erstellen und in `backend/app/main.py` verdrahten.
   * `main.py`-CORS korrigieren (`allow_origins=settings.cors_origins`, kein Wildcard+Credentials) und `Base.metadata.create_all(bind=engine)` aus dem Modul-Import entfernen.
   * `alembic/` initialisieren (`env.py` nutzt `settings.database_url` & `Base.metadata`), initiale Baseline-Revision erstellen und Zusammenspiel mit bestehenden Skripten unter `backend/app/migrations/` verifizieren.

2. **Phase B – API-Zentrale (`market_data/`) & Provider-Migration**
   * `backend/app/services/market_data/` (`contracts.py`, `resilience.py`, `registry.py`, `orchestrator.py`, `providers/yfinance_provider.py`) aufbauen.
   * `yfinance/price_data.py` (924 Z.) entschlacken: reine Lade-/Mapping-Teile in `YFinanceProvider` bzw. dedizierte Helper überführen, Warmup-/Perioden-Logik zentral halten, Kompatibilitäts-Re-Exports in `yfinance/__init__.py` und `yfinance_service.py` bewahren.
   * `AssetPriceService` sowie direkte `yf.Ticker`-Aufrufer in `AlertService`, `HistoricalPriceService`, `FundamentalDataService`, `AnalystService` und `IndexWeightCalculator` auf den `MarketDataOrchestrator` umstellen.

3. **Phase C – Service-Modularisierung (`calculated_metrics`, `alerts`, `indices`)**
   * `calculated_metrics_service.py` (1.693 Z.) in `backend/app/services/calculated_metrics/` zerlegen (`technical.py`, `valuation.py`, `risk.py`, `scores.py`, `chart_display.py`, `aggregator.py`) mit vollständigen Re-Exports in `calculated_metrics_service.py`.
   * `alert_service.py` (955 Z.) in `backend/app/services/alerts/` zerlegen (`batch_loader.py`, `evaluators_price.py`, `evaluators_technical.py`, `evaluators_fundamental.py`, `service.py`); Legacy-Doppelmethoden abbauen, konsequent `alert_core.py` + `MarketDataOrchestrator` nutzen und `AlertService` als Fassade erhalten.
   * Sektor-Aggregationslogik aus `backend/app/routes/indices.py` (`get_index_sector_breakdown`, Z. 677–754) nach `IndexService` verschieben.

4. **Phase D – `routes/stocks.py`-Aufteilung & Service-Extraktion**
   * Inline-Fachlogik aus `stocks.py` in fokussierte Services auslagern:
     * `StockPerformanceService` (`list_stocks_performance`, Z. 334–508)
     * `FundamentalTimeseriesService` (`get_fundamentals_timeseries`, Z. 562–728)
     * `StockPeerService` (`get_stock_peers`, Z. 729–955)
     * `StockBulkService` (`bulk_add_stocks`, Z. 1275–1446)
     * `StockSeasonalityFacade` / Erweiterung `seasonality_service.py` (`get_stock_seasonality`, Z. 2062–2181)
     * `StockMarketUpdateService` (`update_market_data`, Z. 2277–2413)
   * `backend/app/routes/stocks.py` (2.463 Z.) in `backend/app/routes/stocks_subrouters/` (`crud.py`, `watchlist_ops.py`, `market_data.py`, `fundamentals_peers.py`, `analytics.py`) aufteilen; `stocks.py` bleibt als schlanker Aggregator (`APIRouter(prefix="/stocks")`) erhalten, sodass `main.py` und alle URLs stabil bleiben.
   * Strenge Rate-Limit-Dekoratoren auf teure/externe Routen anwenden (`bulk-add`, `update-market-data`, `price-history/refresh`, `fundamentals/refresh`, `search/{query}`, Index-Refresh).

---

## 5. Verification Plan

* **App-Boot, OpenAPI-Vertrag & Migrations-Check:**
  * Startbarkeit ohne implizites `create_all` prüfen (`python -c "from backend.app.main import app; print(len(app.routes))"`).
  * OpenAPI-Pfad-Vergleich vor vs. nach Router-Split (alle bestehenden `/stocks/...`- und `/indices/...`-Routen inklusive Methoden und Response-Schemas müssen exakt identisch bleiben).
  * `alembic check` / `alembic history` sowie Verifikation der Baseline gegen eine Test-DB.
* **Unit- & Integrationstests (`pytest`):**
  * Neue Tests für die API-Zentrale (`tests/unit_tests/test_market_data_orchestrator.py`): Routing per `AssetType`, Capability-Checks (`CRYPTO` vs. `STOCK`), Retry-Backoff, Timeout-Handling und Circuit-Breaker (`OPEN`/`HALF_OPEN`/`CLOSED`).
  * Neue Tests für Betriebshärtung (`tests/unit_tests/test_app_hardening.py`): CORS-Header ohne Wildcard+Credentials-Konflikt, Security-Header, `X-Request-ID`-Weitergabe, einheitliche Error-Payloads und `429 Too Many Requests` beim Rate-Limiter.
  * Neue/angepasste Unit-Tests für extrahierte Services (`StockPeerService`, `StockPerformanceService`, `StockBulkService`, `IndexService.get_sector_breakdown`, `calculated_metrics/`, `alerts/`).
  * Bestehende Suite inklusive `tests/test_modular_yfinance.py`, `tests/test_final_yfinance_modularization.py`, `tests/test_alert_service_performance.py`, `tests/test_update_market_data.py` und `tests/unit_tests/` vollständig grün ausführen (`0 failed`).
* **Linting & CI:**
  * `ruff check backend tests` ohne Fehler und Warnungen.
