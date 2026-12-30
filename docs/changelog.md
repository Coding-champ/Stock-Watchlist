# Change Log

### 2026-12-30 (Backend-Modernisierung: SQLAlchemy 2.0 Stil)

- **SQLAlchemy 2.0 Query-Stil**: `db.query(...)` durch `select()` ersetzt in allen 39 Backend-Dateien (Services, Router, Seed-Skript); `declarative_base()` durch `DeclarativeBase` aus `sqlalchemy.orm` ersetzt; `Column(...)` durch `Mapped[...]`/`mapped_column` in allen 7 Datenmodellen ersetzt.
- **Zeitzonenbewusste UTC-Timestamps**: Alle `default=datetime.utcnow` / `onupdate=datetime.utcnow` in den Modellen durch `datetime.now(timezone.utc)` ersetzt.

### 2026-12-28 (Backend-Zuverlässigkeit: N+1, verschluckte Exceptions, Deprecations)

- **N+1-Abfragen beseitigt**: `admin._asset_item`/`list_admin_assets` lädt Preis-Stats in einer aggregierten Batch-Query; `crud_read.get_stocks` und `search_stocks_db` laden letzte Kursdaten, `ExtendedStockDataCache` und Watchlist-Zuordnungen batched
- **Verschluckte Exceptions**: `except Exception: pass` in `crud_read.py` und `except: pass` in `fundamental_data_service.py` sowie `time_series_utils.py` durch gezieltes Logging ersetzt.
- **Deprecation-Quick-Wins**: `datetime.utcnow()` durch `datetime.now(timezone.utc)` in 13 Backend-Dateien ersetzt; Pydantic `class Config` durch `ConfigDict` in allen 8 Schema-Dateien ersetzt

### 2026-12-28 (Sicherheitshärtung & Tooling-Quick-Wins)

- **CSV-Injection verhindert**: `escapeCell` in [`csvUtils.js`](../frontend/src/utils/csvUtils.js) neutralisiert führende Formel-Präfixe (`=`, `+`, `-`, `@`, Tab, CR) mit vorangestelltem `'` und behandelt `null`/`undefined` sowie `0` sauber.
- **Settings-Cache-Header ergänzt**: `NoCacheMiddleware.API_PREFIXES` in [`middleware.py`](../backend/app/core/middleware.py) deckt nun auch `/settings` ab.
- **Projekt-Konfiguration konsolidiert**: `ruff.toml` und `pytest.ini` in [`pyproject.toml`](../pyproject.toml) zusammengeführt (inkl. erweitertem Ruff-Regelsatz und `[tool.coverage]`-Konfiguration).
- **CI & Abhängigkeits-Updates**: [`.github/dependabot.yml`](../.github/dependabot.yml) für `pip` und `npm` ergänzt sowie `npm audit --audit-level=high` in [`.github/workflows/ci.yml`](../.github/workflows/ci.yml) hinterlegt.

### 2026-12-28 (Datenbankmigrationen mit Alembic abgeschlossen)

- **Alembic-Baseline versioniert**: `alembic/versions/` aus `.gitignore` entfernt und [`0001_baseline.py`](../alembic/versions/0001_baseline.py) mit expliziten `op.create_table()`-Operationen (inkl. bereinigter `DESC`-Indizes in `StockPriceData`/`AssetPriceData` und Enum-Cleanup im Downgrade) eingecheckt.
- **Legacy-Migrationsskripte markiert**: [`backend/app/migrations/README.md`](../backend/app/migrations/README.md) und `scripts/run_migration.py` als historisch gekennzeichnet; neue Schemaänderungen laufen ausschließlich über Alembic.
- **Startskript abgesichert**: `start.sh` führt vor dem Start von `uvicorn` (`--dev` und `--prod`) automatisch `alembic upgrade head` aus und bricht bei Fehlern ab.
- **Migrationstests & Test-Setup**: `tests/api/conftest.py` initialisiert die PostgreSQL-Testdatenbank nun per `alembic upgrade head` statt `Base.metadata.create_all()`; neue Tests in `tests/unit/test_alembic_migrations.py` (Upgrade/Downgrade-Roundtrip, Bestands-DB-Stamp + Vorwärtsmigration) und `tests/api/test_migrations.py` (`alembic check` gegen PostgreSQL).
- **Migrationsanleitung dokumentiert**: `README.md` auf Alembic-Workflow (`upgrade head`, `stamp 0001_baseline` für Bestandsdatenbanken, `check`, `revision --autogenerate`) aktualisiert.

### 2026-12-15 (Rest- & Härtungs-Refactoring: Offene Punkte aus Prio 1–4)

Umsetzung von [implementation_plan_CODE_REVIEW_2026-12-15_open_findings.md](implementation_plans/implementation_plan_CODE_REVIEW_2026-12-15_open_findings.md):

- **Fail-Closed-Produktionskonfiguration**: `Settings` lehnt `ENVIRONMENT=production` ohne explizit gesetzte `DATABASE_URL` ab (Prüfung über `model_fields_set` plus Abgleich gegen den Dev-Default `postgres:postgres`)
- **Eingabelimits durchgesetzt**: `max_bulk_identifiers` greift in `StockBulkService.bulk_add`, beim Admin-Reload (`reload-selected`) und im Earnings-Batch; der CSV-Import liest chunk-weise bis `max_csv_upload_bytes + 1` und prüft `max_csv_rows`, bevor Konstituenten geändert werden; Pagination-/Suchgrenzen (`max_pagination_limit`, `max_search_results`) sind in `crud_read.py`, im Screener (`page`/`page_size`) und beim Stock-Data-Quarters-Limit verdrahtet. Neuer Helfer `validate_refresh_period` begrenzt explizite `<N>d`-Perioden auf `max_refresh_period_days`.

### 2026-12-15 (Inkrementeller Kursabruf)

- **Nur fehlende Kursdaten laden**: `AssetPriceService.load_and_save_price_data` und `HistoricalPriceService.load_and_save_historical_prices` holen bei vorhandener Historie nur noch die fehlenden Daten (Tail ab letztem gespeicherten Datum abzüglich 7 Tage Überlappung, bei begrenzten Perioden zusätzlich der fehlende Kopf) statt der vollen Historie – ein Refresh von `^GSPC` mit `period=max` lädt damit nur neue Balken statt aller ~24.852 Datensätze. `update_recent_prices` delegiert an dieselbe Logik. Mit `force_refresh=true` (neuer Query-Parameter an `POST /indices/{ticker}/load-prices`, `POST /stocks/{id}/price-history/refresh` und dem Legacy-`refresh-history`) lässt sich das volle Periodenfenster weiterhin explizit neu laden und upserten.
- **Provider**: `YFinanceProvider.get_history` unterstützt jetzt auch einseitige `start`-/`end`-Grenzen (vorher nur beide zusammen, sonst Fallback auf `period`).
- **Upsert beschleunigt**: Beide `_save_price_data`-Implementierungen laden vorhandene Zeilen des Abruffensters in einer Query statt einer pro Balken.

### 2026-12-15 (Phase D: API-Verträge und Datenabrufe)

- **Routen-Inventar dokumentiert**: Kanonischer Präfix ist `/stocks`; die vier doppelten `/stock-data`-Aliase für Price-History und Fundamentals sind als Legacy markiert (`deprecated=True`) und in [api_route_inventory.md](api_route_inventory.md) mit Migrationspfad festgehalten. Alle aktiven Pfade sind per OpenAPI-Test festgepinnt.
- **Response-Modelle (hybrid)**: Stabile Endpunkte (Indices-Liste/-Detail/-Constituents, Screener-Run/-Filters, Legacy-Price-History/-Fundamentals, Refresh-Ergebnisse, Volume-Profile) erhalten typisierte Pydantic-`response_model`s; komplexe Chart-/Metrik-Payloads bleiben vorerst untypisiert.
- **Fehler-Leaks geschlossen**: Verbleibende `detail=f"...{str(e)}"`-Pfade in `stock_data.py` und `fundamentals_peers.py` durch generische Meldungen ersetzt; interne Details werden geloggt.
- **`price_data.py` zerlegt**: Aufteilung in `price_periods` (Zeitraum/Warmup), `price_loading` (History-Frames), `price_indicators` (Indikatoren/Events), `price_serialization` (Payloads) und `price_fast_data` (Fast/Extended); `price_data.py` bleibt als Fassade mit unveränderten Importpfaden.
- **`schemas`/`models` aufgeteilt**: `schemas.py` und `models/__init__.py` in Domänenpakete (`schemas_pkg`, `models_pkg`) zerlegt; öffentliche Re-Exports über Fassaden bleiben kompatibel, alle 15 Tabellen registrieren weiterhin auf `Base.metadata`.
- **Earnings-Batch verifiziert**: Der in Phase E eingeführte Batch-Endpunkt (`POST /stocks/earnings-batch`) erfüllt die Phase-D-Anforderungen (begrenzte Batchgröße, normalisierte Antwort, partielle Fehler je Aktie).

### 2026-12-14 (Phase E: Frontend-Ladepfade, Initial-Bundle & Earnings-Batch)

- **Routen-Lazy-Loading**: Große Seitenbereiche (Admin, Portfolio, Earnings, Investment-Check, Screener, Alerts, Stock-/Index-Detail, Index-Übersicht inkl. CorrelationHeatmap, PerformanceGallery-Drawer) werden per `React.lazy`/`Suspense` erst bei Routenwechsel geladen; die Watchlist-Route bleibt als Standardansicht eager.
- **ErrorBoundary eingeführt**: Neue `ErrorBoundary`-Komponente fängt Render- und Lazy-Fehler pro Bereich ab und zeigt einen Fallback im bestehenden `.empty-state`-Muster mit Retry; Reset bei Routenwechsel über `resetKey`, Lade-Fallback im `.loading`-Muster mit `role="status"`.
- **Earnings-Batch-Endpunkt**: Neuer `POST /stocks/earnings-batch` mit typisierten Schemas (`EarningsBatchRequest`/`EarningsBatchItem`/`EarningsBatchResponse`); ein DB-Query für alle Aktien, Deduplizierung, Limit über `max_bulk_identifiers`.
- **EarningsView auf Batch umgestellt**: Ein Batch-Request statt Calendar-Request pro Aktie plus Extended-Data-Requests für die Zeitzone; neuer Query-Key `earningsBatch(stockIds)`; partielle Fehler werden angezeigt statt Aktien still wegzulassen.

### 2026-12-14 (Phase B: API-Härtung und sichere Betriebsdefaults)

- **Produktionskonfiguration gehärtet**: `DATABASE_URL` ist in `ENVIRONMENT=production` explizit erforderlich; `.env.example` enthält ausschließlich sichere Platzhalter.
- **Eingabe- und Ressourcenlimits zentral**: `max_bulk_identifiers` (100), `max_csv_upload_bytes` (5 MiB), `max_csv_rows` (3000), `max_pagination_limit` (100), `max_search_results` (50), `max_refresh_period_days` (365), `docs_enabled` als konfigurierbare Settings.
- **Generische Fehlerantworten**: Alle `detail=str(exc)`-Pfade in Routern und Services ersetzt durch generische Client-Meldungen; interne Details werden mit `logger.exception` und Request-ID geloggt.
- **Rate-Limits erweitert**: Bulk-Add, CSV-Import, Admin-Reload, Screener, Chart, Technical Indicators, Price History, Fundamentals, Refresh-Endpunkte, Volume Profile, Fast Data, Calendar und Extended Data.
- **CSV-Upload begrenzt**: `import_constituents_from_csv` prüft Dateigröße vor dem vollständigen Einlesen.
- **CORS und Security-Header**: `allow_credentials=False`, erlaubte Methoden/Headers eingeschränkt, CSP im Report-Only-Modus (`Content-Security-Policy-Report-Only`) ergänzt.
- **API-Dokumentation steuerbar**: `/docs`, `/redoc` und `/openapi.json` in Produktion deaktivierbar via `docs_enabled`.
- **Dev/Prod-Start getrennt**: `start.sh` unterscheidet `--dev` (mit `--reload`) und `--prod` (ohne Reload, lokale Bindung); externe Exposition setzt TLS/Reverse-Proxy voraus.
- **Alembic-Baseline verifiziert**: `alembic history` zeigt `0001_baseline` als Head; `alembic check` läuft gegen die CI-Testdatenbank ohne Drift.

### 2026-12-14 (Phase C: Cache- und Scheduler-Lebenszyklus)

- **In-Memory-Cache begrenzt und threadsicher**: `SimpleCache` begrenzt den Bestand auf 1.000 Einträge, entfernt abgelaufene Einträge deterministisch und verwendet LRU-Eviction; Chart-Cache-Einträge lassen sich ticker-spezifisch invalidieren.
- **Scheduler-Owner explizit festgelegt**: Scheduler-Start und -Shutdown sind an den FastAPI-Lifespan gebunden. `ENABLE_SCHEDULER` ist standardmäßig deaktiviert und darf nur auf einem einzelnen Prozess aktiviert werden; Betriebsanweisungen in `.env.example` und `README.md` ergänzt.

### 2026-12-14 (Phase A: Test- und CI-Verlässlichkeit abgeschlossen)

- **Test-Struktur konsolidiert**: `tests/unit_tests` in `tests/unit` überführt; alle 17 Unit-Tests liegen nun in einem einzigen Ordner. `pytest.ini` sammelt `tests/api` und `tests/unit`.
- **Manuelle Skripte ausgelagert**: 24 manuelle Test- und Debug-Skripte aus `tests/` nach `tools/debug/` verschoben; `tests/` enthält nur noch automatisierte pytest-Tests.
- **Operative Skripte getrennt**: `load_constituent_prices.py`, `calculate_index_weights.py` und `check_and_populate_indices.py` aus `tools/` nach `scripts/` verschoben.
- **Test-Abhängigkeit deklariert**: `psutil>=6.0.0,<7` zu `requirements-dev.in` und `requirements-dev.txt` (mit Hash) hinzugefügt
- **Dokumentation aktualisiert**: `README.md`, `tests/README.md`, `.github/workflows/ci.yml` und Feature-Docs auf die neue Teststruktur und Pfade angepasst.
- **Validierung**: 99 Unit-Tests bestanden; `ruff check` auf allen Testzielen grün.

### 2026-12-11 (Priorität 4: Frontend-Toolchain, Laufzeiten & Abhängigkeiten)

- **Frontend-Toolchain modernisiert**: Create React App durch Vite ersetzt; Produktionsausgabe bleibt in `build`, API-Proxy und Kompatibilität mit bestehenden API-Umgebungsvariablen bleiben erhalten.
- **Test-Infrastruktur erneuert**: Jest durch Vitest ersetzt, bestehende Tests migriert und kritische Nutzerflüsse für Watchlists, Screener, Portfolio, Alarme und Investment-Check ergänzt.
- **React Query v5 eingeführt**: Hooks und Mutationen auf die Objekt-API migriert; Lade-, Fehler-, Cache- und Toast-Verhalten beibehalten.
- **Laufzeiten und Abhängigkeiten aktualisiert**: Python 3.14 und Node.js 26 für Entwicklung und CI festgelegt, Python-Abhängigkeiten reproduzierbar gelockt sowie Python- und npm-Sicherheitsprüfungen in die CI aufgenommen.
- **Validierung**: 68 Backend-Tests und 31 Frontend-Tests bestanden; Frontend-Lint und Produktions-Build erfolgreich, `npm audit` ohne bekannte Schwachstellen.

### 2026-12-11 (Phase D: Stock-Routen-Aufteilung & Service-Extraktion)

- **Stock-Routen modularisiert**: `routes/stocks.py` ist jetzt ein schlanker `/stocks`-Aggregator für spezialisierte Sub-Router für CRUD, Watchlist-Operationen, Marktdaten, Fundamentals/Peers und Analytics; bestehende Pfade und OpenAPI-Verträge bleiben unverändert.
- **Fachlogik in Services ausgelagert**: Performance, Fundamentals-Zeitreihen, Peer-Vergleiche, Bulk-Imports, Seasonality und Markt-Datenupdates werden jetzt durch `StockPerformanceService`, `FundamentalTimeseriesService`, `StockPeerService`, `StockBulkService`, `StockSeasonalityFacade` und `StockMarketUpdateService` verarbeitet.
- **Teure Routen abgesichert**: Strikte Rate-Limits wurden für Bulk-Import, Suchaufrufe, Markt- und Historien-Refreshes, Fundamentals-Refreshes sowie die Index-Gewicht-Neuberechnung ergänzt.
- **Historien-Reihenfolge korrigiert**: `HistoricalPriceService` liefert gefilterte Kursdaten chronologisch aufsteigend zurück; bei `limit` werden die jüngsten Datensätze zuerst ausgewählt und danach ebenfalls chronologisch ausgegeben.

### 2026-12-11 (Phase C: Service-Modularisierung)

- **Calculated-Metrics-Modularisierung**: Die Berechnungsimplementierungen sind in fokussierte Pakete für Technik, Bewertung, Risiko, Scores, Chart-Anzeige und Aggregation aufgeteilt; `calculated_metrics_service.py` bleibt als vollständige Re-Export-Fassade kompatibel.
- **Alert-Modularisierung**: Die Alert-Fassade bleibt unter `backend/app/services/alert_service.py` erhalten, die Implementierung lebt jetzt unter `backend/app/services/alerts/service.py`; `BatchAlertDataLoader` und eigenständige Preis-, Fundamental- und Technik-Evaluatoren bilden den gemeinsamen Auswertungspfad.
- **Index-Sektor-Aggregation**: Die Sektoraufschlüsselung liegt jetzt in `IndexService.get_sector_breakdown()`; die HTTP-Route in `routes/indices.py` delegiert ausschließlich an den Domain-Service.

### 2026-12-11 (Phase B: API-Zentrale & Provider-Migration)

- **API-Zentrale eingeführt**: Zentrale Marktdaten-Module unter `backend/app/services/market_data/` mit `contracts.py`, `resilience.py`, `registry.py`, `orchestrator.py` und `providers/yfinance_provider.py` ergänzt; normalisierte OHLCV-, Quote-, Search- und Capability-Verträge stehen für zukünftige Provider bereit.
- **Provider-Migration abgeschlossen**: `AssetPriceService`, `HistoricalPriceService`, `FundamentalDataService`, `AnalystService`, `IndexWeightCalculator` und `AlertService` nutzen den `MarketDataOrchestrator`; die modularen yfinance-Kompatibilitätsschichten für Stock-Info, Preise, Charts, Finanzen und ISIN-Auflösung greifen ebenfalls über die API-Zentrale zu.
- **Betriebsresilienz zentralisiert**: Retry mit Backoff, synchrone Timeout-Erfassung und Circuit-Breaker-Zustände (`CLOSED`/`OPEN`/`HALF_OPEN`) sind in der Marktdaten-Zentrale eingebunden; Provider-Fehler werden über einheitliche Domain-Fehler behandelt.
- **Direkte Provider-Aufrufe reduziert**: Direkte `yf.Ticker`-/`yf.search`-Aufrufe in produktiven Services, Kompatibilitätsmodulen und Wartungsscripts wurden auf den YFinance-Provider konsolidiert. Die Legacy-Imports und Re-Exports bleiben für bestehende Aufrufer erhalten.

### 2026-12-10 (Marktbreite, Alert-Bedingungen & Seasonality)

- **Marktbreite ohne Daten**: Historische Breadth-Anfragen liefern bei fehlenden aktiven Indexmitgliedern oder Kursdaten eine leere Historie mit `data_status` statt `400 Bad Request`; das Dashboard zeigt den Grund an.
- **Alert-Bedingungen vereinheitlicht**: `above`/`greater_than`, `below`/`less_than` und `equals` werden bei der Auswertung auf die internen Operatoren abgebildet.
- **Seasonality-Warnungen entfernt**: Monatsende-Resampling nutzt einen expliziten `MonthEnd`-Offset und `pct_change(fill_method=None)`.

### 2026-12-10 (Phase A: Backend-Betriebsfundamente)

- **Zentrale Konfiguration und Logging**: `Settings` bündelt Datenbank-, CORS-, Rate-Limit-, Scheduler- und Provider-Timeout-Einstellungen; strukturiertes JSON-Logging ergänzt Request-IDs aus dem Middleware-Kontext.
- **API-Härtung**: Explizite CORS-Ursprünge ersetzen den Wildcard mit Credentials; Request-ID- und Security-Header-Middleware, globale Fehlerantworten sowie In-Memory-Rate-Limiting mit `slowapi` sind eingebunden.
- **Migrationen**: Alembic mit Baseline auf Basis der SQLAlchemy-Metadaten eingerichtet; automatisches `Base.metadata.create_all()` beim Import von `main.py` entfernt. `.env.example` dokumentiert die nötigen Beispielwerte.

### 2026-12-08 (Priorität-1-FastAPI-Refactoring & Test-Konsistenz)

- **Extended-Data-Normalisierung zentralisiert**: Dreifach duplizierte Mapping-Blöcke in `backend/app/routes/stocks.py` (`/extended-data`, `/detailed`, `/with-calculated-metrics`) entfernt und in `build_extended_stock_data`, `coerce_int_safe` sowie `coerce_float_safe` unter `backend/app/services/stock_service.py` konsolidiert – inklusive einheitlicher Fallbacks für `sharesShortPriorMonth`, `shortPercent*` und `averageVolume10Days`-Varianten.
- **Startup-Logging bereinigt**: `print()`-Warnungen beim Datenbank-Bootstrap in `backend/app/main.py` auf `logger.warning()` umgestellt.
- **Veraltete Backend-Tests aktualisiert**: `tests/test_screener_query_builder.py` auf die 4-Tupel-Signatur `(cte_sql, where_with_joins, params, flags)` inkl. `include_technical=True`-Testfall umgestellt, `test_invalid_stock_id` in `tests/unit_tests/test_volume_profile_unit.py` auf `HTTPException` (`404`) angepasst und `test_peers_endpoint_structure` in `tests/unit_tests/test_fundamentals_and_peers.py` an das aktuelle `/peers`-Schema angeglichen.
- **Pytest-Warnungen & neue Unit-Tests**: `PytestReturnNotNoneWarning`s in `tests/test_utils_consolidation.py` und `tests/test_refactoring_dependencies.py` durch `assert`-Prüfungen und UTF-8-CLI-Ausgabe behoben sowie `tests/unit_tests/test_stock_extended_data_mapper.py` ergänzt.

### 2026-12-06 (Priorität-3-Frontend-Architektur & Modularisierung)

- **StockChart-Architektur (State-of-the-Art)**: Zentrale `useChartReducer`-Zustandsmaschine, unidirektionale React-Query-Datenabfrage (`useChartData`, `useChartIndicators`, `useChartEvents`) ohne Ref-Rücksync-Loops, vereinheitlichte `UnifiedPriceChart`-Komponente (Linie + Kerzenchart) sowie nativer SVG/Canvas-Export (`useChartExport`).
- **Detailansicht & Kennzahlen modularisiert**: `StockDetailPage` (`useStockDetailData` + `StockDetailHeader`, `StockOverviewSubtab`, `StockFundamentalsSubtab`) und `CalculatedMetricsTab` (`useCalculatedMetrics` + 7 fokussierte Kennzahlen-Sektionen) in schlanke, wartbare Module zerlegt.
- **Einheitliches Server-State-Handling**: Zentrale `queryKeys`-Fabrik (`frontend/src/utils/queryKeys.js`) und erweiterte `apiJson`/`useApiQuery`/`useApiMutation`-Helfer über `EarningsView`, `AnalystTab`, `SeasonalityTab`, `FundamentalsTimeSeriesTab`, `SectorComparisonTab`, `ScreenerView`, `PortfolioView`, `AdminView`, `AlertsView`, `StocksSection`, `WatchlistExpiryNotifications`, `useInvestmentCheck` und `StockSearchBar` ausgerollt; Doppelabruf- und Race-Condition-Effekte entfernt.
- **Globale UI-Dienste, Routing & CSS Modules**: Zentraler `UIContext` (einheitliches Toast-Portal + Promise-basierter `ConfirmDialogModal`), `HashRouter`-Deep-Links (`/watchlist/:id`, `/stocks/:id`, `/indices/:symbol`, `/screener`, `/earnings`, `/alerts`, `/portfolio`, `/investment-check`, `/admin`) ohne FastAPI-Routing-Eingriffe sowie schrittweise Migration der umgebauten Prio-3-Module auf CSS Modules mit Design-Tokens aus `variables.css`.

### 2026-12-05 (Priorität-1-Abschluss)

- **Extended-Data-Schema vervollständigt**: `price_data.previous_close`, `balance_sheet` und `fiscal_year_data` im Detail-Payload ergänzt.
- **Serverseitige Validierung**: Explizite Allowlists für `PUT /settings` (`theme`, `display_mode`, `default_page`), positive ID-Prüfung für `:id`-Routen sowie Bereichsgrenzen für Query-Limits und Screener-Filter ergänzt.
- **Query-Parameter-Guards**: `watchlist_id`, `source_watchlist_id`, `stock_id` (Alerts) mit `ge=1`; `risk_free_rate` mit `ge=0, le=1`; Pagination-Limits (`limit`, `page`) mit `ge=1, le=1000` validiert.
- **Fehler-Handling**: `useApi` extrahiert `detail`/`message` aus JSON-Fehlerantworten für lesbare Toasts (statt rohem JSON).
- **Bestätigungs-Modals & Log-Bereinigung**: Verbliebene `window.confirm`-Dialoge (Portfolio, Admin, Alarme) durch einheitliches `ConfirmDialogModal` ersetzt und restliche Debug-`console.log`-Ausgaben entfernt.
- **Legacy-Endpunkt**: Alte Route `/stock-data/:id` entfernt; Test auf `/stocks/:id/price-history` migriert.
- **ActionMenu**: Unbenutzter `onShowChart`-Prop entfernt.

### 2026-12-05 (Vorbereitungen für weiteres Refactoring)

- **CI-Pipeline etabliert**: ruff, pytest und ESLint
- **Endpoint /peers**: Gibt echten Werte oder eine leere Liste zurück. Keine Mockdaten.
- **Produktions-Build funktioniert jetzt**: nach npm run build erreicht das Frontend die API unter derselben Adresse.
- Die Index-Statistiken nutzen die normale API-Basis statt fest eingetragener Ports.
- Alerts vom Typ ma_cross, percent_from_sma, trailing_stop, earnings und volume_spike können nun ausgelöst werden - vorher nicht erreichbar.
- **Warmup-Berechnung korrigiert**: einige Chart-Indikatoren haben am linken Rand wieder Werte.
- Kopieren in eine Watchlist, in der die Aktie schon ist, gibt jetzt 409 zurück statt 201.

### 2026-12-05 (Priorität-1-Refactoring)

- **Theme-Vertrag vereinheitlicht**: Doppelte Theme-Definition im Backend konsolidiert, einheitliches Array-Format mit abgestimmten CSS-Design-Tokens (`variables`) bereitgestellt und Theme-Ladevorgang im Frontend normalisiert
- **API-Verträge korrigiert**: Aufrufe von nicht existierendem `/stock-data/:id` auf `/stocks/:id/price-history` umgestellt, `limit`-Parameter validiert und Detail-/Extended-Data-Antworten um strukturierte Kennzahlen-Gruppen ergänzt
- **Watchlist-Tabelle modularisiert**: Alle zehn zuvor ungenutzten Tabellen-Hooks und UI-Komponenten (Datenabruf, Auswahl, Sortierung, Aktionsmenü, Karten, Sparkline, Performance-Kachel, Lösch- und Transfer-Modals) repariert und sauber in die Tabelle integriert
- **Validierung & Bereinigung**: Allowlist-Prüfung für Einstellungen (`theme`, `display_mode`, `default_page`), sichere `http:`/`https:`-Link-Prüfung für Investor-Relations-URLs sowie Entfernung von Debug-`console.log`-Resten und `window.alert`-Fallbacks
