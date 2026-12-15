# Code-Review: Stock-Watchlist — Maintenance & Best Practices

Stand: Commit `a0b9870` (main, „fix: no data in watchlist sparklines“). Aktualisierung des Reviews auf Basis von `5783a90`; seither 48 Commits. Grundlage: statische Analyse und Vermessung des Quellcodes (Backend ca. 22.700 Zeilen Python in 150 Dateien, Frontend ca. 19.800 Zeilen JS/JSX in 132 Dateien plus ca. 10.200 Zeilen CSS). Der Code wurde gelesen und vermessen, aber nicht ausgeführt; Aussagen zum Laufzeitverhalten sind aus dem Code abgeleitet und als solche markiert. Frühere Audits liegen in `docs/code_reviews/archive/`; Umsetzungspläne in `docs/implementation_plans/`.

**Status-Legende:** ✅ erledigt · 🟡 teilweise erledigt · ❌ offen · 📋 im Backlog ([feature_backlog.md](../feature_backlog.md))

## 1. Gesamtbild

| Bereich | Bewertung (vorher) | Bewertung (jetzt) | Kernaussage |
|---|---|---|---|
| Backend-Struktur | mittel | **gut bis mittel** | `routes/stocks.py` (2.629 Zeilen) ist in Sub-Router und Services zerlegt; `routes/indices.py` (810 Zeilen) ist der neue größte Router |
| Backend-Erweiterbarkeit | schwach bis mittel | **mittel** | Market-Data-Provider-Interface und Alert-Evaluatoren existieren; Indikator-Duplikate und untypisierter JSON-Cache bleiben |
| Frontend-Struktur | mittel | **gut bis mittel** | `StockTable` 1.551 → 420, `StockChart` 1.261 → 379 Zeilen; `App.js` ist mit React Router jetzt Router *und* Layout (641 Zeilen) |
| Frontend-Datenzugriff | schwach | **mittel** | Zentraler `apiJson`-Helper, React Query v5 mit `useQuery`/`useMutation` und Query-Key-Factory; kein `api/`-Modul je Ressource, Sparkline-N+1 bleibt |
| Tests | schwach | **mittel** | Backend: 205 Testfunktionen mit `TestClient` und `conftest.py`; Frontend: 12 Testdateien (Vitest). Keine Server-abhängigen Debug-Tests mehr in `tests/` |
| Tooling / Betrieb | schwach | **mittel** | CI (Ruff, pytest, ESLint, Vitest, Build, Audits), gepinnte Hashes, Alembic-Baseline, Rate-Limiting und Security-Header vorhanden. Weiter offen: Auth, Docker, Prettier/Pre-commit, `pyproject.toml` |

Die Priorität-1-Punkte des alten Reviews sind weitgehend umgesetzt (Commits `cb6ae8c`, `92d458f`, `7309113`, `d908dd8`, `aacc0c9`, `bffe3c9`, `89fa27f`, `fefed23`, `59a7471`, `7385fab`). Die größten verbleibenden Probleme sind: keine Authentifizierung, doppelte Endpunkte `/stocks/*` vs. `/stock-data/*`, SQLAlchemy-1.x-Stil (`db.query`, `Column`, `declarative_base`), 237 `except Exception` im Backend und der weiterhin untypisierte `extended_data`-JSON-Cache.

## 2. Backend (FastAPI, SQLAlchemy, yfinance)

### 2.1 Modularität und Struktur

**✅ `routes/stocks.py` zerlegt.** Die Datei ist jetzt eine 14-zeilige Fassade, die Sub-Router unter `routes/stocks_subrouters/` einbindet (`crud_read`, `crud_write`, `watchlist_ops`, `market_data`, `fundamentals_peers`, `analytics`, `analytics_calculated`, `analytics_extended`). Geschäftslogik liegt in Services (`StockPeerService`, `StockPerformanceService`, `StockBulkService`, `FundamentalTimeseriesService` u. a.). Der modulglobale `_indicator_refresh_tracker` ist entfernt. Verbleibend: Die Sub-Router sind mit zusammen ca. 2.100 Zeilen weiterhin groß (`market_data.py` 414, `crud_write.py` 307, `analytics_calculated.py` 301 Zeilen), enthalten zusammen 31 `db.query`-Aufrufe und 25 `except Exception`-Blöcke, und `crud_read.py` legt weiterhin einen eigenen Logger `analyst_debug` an.

**🟡 📋 Überlappende Endpunkte `/stocks/*` und `/stock-data/*` bestehen weiter.** Preis-Historie und Fundamentaldaten existieren doppelt: `GET /stocks/{id}/price-history` (`market_data.py`) und `GET /stock-data/{id}/price-history` (`stock_data.py`, mit `response_model`), `GET /stocks/{id}/fundamentals` (`fundamentals_peers.py`) und `GET /stock-data/{id}/fundamentals`, dazu `POST /stocks/{id}/price-history/refresh` vs. `POST /stock-data/{id}/refresh-history` sowie `POST /stocks/{id}/fundamentals/refresh` vs. `POST /stock-data/{id}/refresh-fundamentals`. Eine Route-Inventur liegt in `docs/api_route_inventory.md` vor; die Dubletten sind dokumentiert, aber nicht entfernt. Es ist weiterhin nicht erkennbar, welcher Endpunkt maßgeblich ist.

**🟡 📋 Indikator-Berechnung konsolidiert, aber nicht vereinheitlicht.** `calculated_metrics_service.py` (1.693 Zeilen) ist in `services/calculated_metrics/` aufgeteilt (`technical` 657, `scores` 313, `aggregator` 275, `risk` 231, `chart_display` 204, `valuation` 108 Zeilen) und `yfinance/price_data.py` in `price_periods`, `price_loading`, `price_indicators`, `price_serialization`, `price_fast_data`. RSI/MACD/Bollinger existieren aber weiterhin doppelt (`indicators_core.py` und `technical_indicators_service.py`, 784 Zeilen), Stochastik zusätzlich in `calculated_metrics/technical.py`, ATR nur dort. `crud_read.py` importiert RSI/MACD weiterhin unter Alias (`ta_calculate_rsi`). Eine einzige Quelle pro Indikator fehlt weiterhin.

**🟡 Service-Schicht mit einheitlicheren Mustern, aber Fassaden bleiben.** Klassen mit DB-Session sind jetzt der Regelfall; `yfinance_service.py` und `alert_service.py` sind reine Re-Export-Fassaden (8 Zeilen), `calculated_metrics_service.py` eine 64-zeilige Kompatibilitäts-Fassade. `StockQueryService` wirft weiterhin `HTTPException` (ebenso `FundamentalTimeseriesService`, `StockBulkService`, `StockMarketUpdateService` — 13 Vorkommen in `services/`). `services/__init__.py` enthält nur einen Kommentar. Die Zahl funktionslokaler Importe ist von 46 auf 57 gestiegen (u. a. in `main.py` und `crud_read.py`).

**✅ Modelle und Schemas nach Domäne aufgeteilt.** `models_pkg/` (stocks, watchlists, alerts, indices, portfolio, assets, core) und `schemas_pkg/` (14 Module nach Domäne) ersetzen die früheren Monolithen; `models/__init__.py` und `schemas.py` sind 12–13-zeilige Re-Exporte.

**🟡 Repository-Hygiene verbessert, nicht abgeschlossen.** Die Debug-Skripte aus `tests/` sind nach `tools/debug/` verschoben (28 Dateien in `tools/`). Weiterhin parallel: `scripts/` (6 Python-Skripte), `backend/app/scripts/` (Seed/Backfill), `examples/` (2 Dateien) und `data/sample_data/` mit JSON-Dumps im Repo.

### 2.2 Eine Aufgabe je Funktion

Die größten Funktionen sind deutlich geschrumpft. `yfinance/price_data.get_chart_data` ist von 512 auf 72 Zeilen gefallen (Pipeline aus `load_chart_history` → `compute_chart_indicators` → `apply_visible_cutoff` → `build_chart_points` in eigenen Modulen). `get_stock_peers` (239) und `get_stock_detailed` (218) liegen jetzt als `StockPeerService.get_peers` bzw. in `analytics_extended.py` (162 Zeilen).

Verbleibende Funktionen über 150 Zeilen (AST-vermessen, Auswahl):

| Funktion | Zeilen | Vermischte Aufgaben |
|---|---|---|
| `statistics_service.calculate_index_statistics` | 272 | Datenbeschaffung und rund zehn verschiedene Kennzahlen |
| `screener_query_builder.build_query_parts` | 264 | Ein Block je Filter, SQL per String-Verkettung |
| `calculated_metrics/aggregator.calculate_all_metrics` | 244 | Orchestrierung aller drei „Phasen“ in einer Funktion |
| `financial_data.get_stock_calendar_and_earnings` | 227 | Abruf, Parsen vieler yfinance-Formate, Normalisierung |
| `calculated_metrics/chart_display.calculate_chart_metrics_for_display` | 172 | Berechnung und Anzeigeaufbereitung |
| `price_fast_data.get_extended_stock_data` | 173 | Abruf und Normalisierung erweiterter Daten |
| `routes/stocks_subrouters/analytics_extended.get_stock_detailed` | 162 | Watchlist-Kontext, Cache, Fallback-Fetch, Merge, Antwortaufbau |
| `routes/stocks_subrouters/analytics_calculated.get_stock_with_calculated_metrics` | 157 | Kennzahlen, Cache, Antwortaufbau |

Typische Symptome im Detail (weiterhin vorhanden):

- `get_stock_detailed` prüft per `getattr(cache_service, 'get_cached_extended_data')`, ob eine Methode der eigenen Klasse existiert, und loggt `dir(cache_service)`. Gleiches Muster in `analytics_calculated.py` und `market_data.py`. Das ist stehen gebliebener Debug-Code.
- `crud_read.get_stocks` baut weiterhin transiente `StockModel`-Instanzen aus Dicts, damit das Response-Schema passt (DTOs wären der saubere Weg).
- `get_stocks` enthält weiterhin den Block zur Ermittlung der IR-Website in zwei Varianten (Batch und „Fallback“).

### 2.3 Erweiterbarkeit

- **🟡 📋 Alerts:** `AlertService` (955 Zeilen) ist in `services/alerts/` modularisiert (`service.py` 174, `evaluators_technical.py` 129, `batch_loader.py` 79, `evaluators_price.py` 60, `evaluators_fundamental.py` 25 Zeilen) mit Batch-Ladung statt N+1-Einzelabrufen. Die Evaluatoren sind freie Funktionen je Typ, keine Registry/Strategy-Klassen mit gemeinsamer Schnittstelle; ein neuer Typ erfordert weiterhin Änderungen an Service, `BatchAlertDataLoader` und Frontend (`currencyUtils.getAlertTypesForStock`). Die doppelten `_optimized`-Varianten sind zusammengeführt — es gibt nur noch `_check_alert_optimized` als Dispatcher.
- **✅ Datenquelle:** Ein `MarketDataProvider`-Interface existiert (`services/market_data/contracts.py` mit `AssetCapabilities`, DTOs und `UnsupportedCapabilityError`), dazu `YFinanceProvider`, `MarketDataOrchestrator`, Registry sowie `ResilientCallExecutor` mit Timeout (15 s), Retries und Circuit Breaker (`resilience.py`). Routen importieren yfinance nicht mehr direkt. Verbleibend: Die Admin-Ansicht setzt `data_source="yfinance"` weiterhin als Konstante (`routes/admin.py`), und der Provider nutzt an vier Stellen `ticker.info` (langsamster yfinance-Pfad).
- **🟡 Asset-Typen:** `historical_price_service.py` (449) und `asset_price_service.py` (480 Zeilen) bestehen parallel; eine Vereinheitlichung über das Provider-Interface ist angelegt, aber nicht abgeschlossen.
- **❌ 📋 Screener:** Jeder Filter ist weiterhin ein eigener handgeschriebener SQL-Block in `screener_query_builder.build_query_parts` (264 Zeilen). Parameter werden gebunden (kein offensichtliches Injection-Risiko), eine deklarative Filterdefinition fehlt weiterhin.
- **❌ 📋 Untypisierter JSON-Cache:** `extended_data` wird weiterhin mit wechselnden Schlüsseln gelesen (`marketCap` in 6 Dateien, `market_cap` in 21 Dateien, `irWebsite`/`ir_website` in je 4–5 Dateien, dazu `financial_ratios.market_cap`). Ohne normalisiertes Schema beim Schreiben muss jeder Leser alle Varianten kennen.

### 2.4 Best Practices und Korrektheit

**Erledigt seit dem letzten Review**

- **✅ Mock-Peers entfernt** (Commit `cb6ae8c`): `/stocks/{id}/peers` liefert keine erfundenen Peers mehr; `StockPeerService` gibt bei fehlendem Sektor/Industrie eine leere Liste zurück. Das Flag `used_mock` existiert nur noch als `False` in `fundamental_timeseries_service.py`.
- **✅ Migrationssystem:** `alembic/` existiert mit `env.py` und `versions/0001_baseline.py`; `Base.metadata.create_all` wird im Backend-Code nicht mehr aufgerufen (nur noch in der Baseline-Migration selbst). Die 11 Ad-hoc-Skripte in `backend/app/migrations/` liegen weiterhin parallel ohne Versionstabelle.
- **✅ Zentrale Fehlerbehandlung:** `core/exceptions.py` registriert Handler für `HTTPException`, Validierung, Provider-Fehler (502/504/503/501) und unerwartete Fehler (500) mit `request_id`; `core/logging.py` konfiguriert strukturierte Logs (JSON/Text per Settings), `core/middleware.py` liefert Security-Header, No-Cache und Request-ID-Logging.
- **✅ Rate-Limiting und Ressourcenlimits:** `slowapi` mit Default-Limit (100/min) und Market-Data-Limit (20/min), dazu Limits für Bulk-Identifikatoren, CSV-Uploads, Pagination und Suche in `config.py`.
- **✅ Konfiguration:** `Settings` mit `pydantic-settings` (`config.py`, `model_config`); `load_dotenv` ist aus dem Backend verschwunden. `os.getenv` kommt nur noch in den Migrationsskripten vor. Der Default `postgres:postgres` steht weiterhin in `config.py`, wird in Produktion aber per Validator geprüft.
- **✅ CORS:** `allow_origins` aus den Settings (localhost/127.0.0.1 auf 3000/5173), `allow_credentials=False`.
- **✅ In-Memory-Cache:** `SimpleCache` mit LRU-Eviction (`OrderedDict`, `max_size=1000`), `RLock` und Ablauf beim Zugriff; `invalidate_chart_cache` löscht jetzt tatsächlich per `delete_prefix`. Weiterhin prozesslokal und bei mehreren Workern inkonsistent.
- **✅ Scheduler-Lifecycle:** Start/Stop im `lifespan`-Context-Manager, per `ENABLE_SCHEDULER` abschaltbar (Default: aus). Bei mehreren Workern mit aktiviertem Scheduler laufen Alert-Prüfungen weiterhin mehrfach — ein eigener Scheduler-Prozess fehlt.
- **✅ `lifespan` statt `on_event`:** 0 Vorkommen von `on_event`, `lifespan` in `main.py` aktiv.

**Kritisch / Wichtig (weiterhin offen)**

- **❌ Keine Authentifizierung**, auch nicht für `/admin` (8 Endpunkte: Asset-CRUD, Archivierung, Bulk-Reload). Kein `Depends` mit Auth, kein API-Key. Zusammen mit den offenen Schreib-Endpunkten (Watchlists, Alerts, Settings, Portfolio, Indices) ist die App nur lokal vertretbar.
- **🟡 Fehlerbehandlung:** 237 `except Exception` im Backend (vorher ca. 290), davon ca. 21 mit direktem `pass` (Schwerpunkt `yfinance/financial_data.py` mit 10). Die zentralen Handler fangen jetzt ab, was durchschlägt; verschluckte Fehler in den Services bleiben.
- **🟡 N+1-Abfragen:** `admin._asset_item` macht weiterhin zwei Queries je Asset (letzter Kurs + Zählung). `StockPeerService` macht zwei Queries je Peer und lädt ohne Treffer alle Aktien. `crud_read.get_stocks` delegiert an `StockService.get_stocks_in_watchlist` (gebessert), ruft aber weiterhin pro Aktie `_get_latest_stock_data` auf.
- **🟡 Externe Aufrufe im Request-Pfad:** yfinance läuft jetzt über den Provider mit Timeout/Retries/Circuit Breaker. Die Handler rufen den Provider aber weiterhin synchron im Request auf; Hintergrund-Jobs für den Datenabruf fehlen. `ticker.info` wird im Provider an vier Stellen genutzt.
- **🟡 API-Verträge:** `screener.py` hat jetzt `response_model` (2 von 2), `stock_data.py` 6 von 11, `indices.py` nur 3 von 19 Endpunkten. Viele Antworten sind weiterhin `Dict[str, Any]`; das OpenAPI-Schema ist für Client-Generierung nur eingeschränkt brauchbar.

**Nicht mehr Stand der Technik**

| Ist | Aktuell üblich | Status |
|---|---|---|
| `@app.on_event("startup")` | `lifespan`-Context-Manager | ✅ erledigt |
| `declarative_base()` aus `sqlalchemy.ext`, `Column(...)`, `db.query(...)` (175 Vorkommen, 0× `select()`, 0× `Mapped[...]`) | `DeclarativeBase`, `Mapped[...]` / `mapped_column`, `select()` (SQLAlchemy-2.0-Stil) | ❌ offen |
| Pydantic `class Config:` (11 Vorkommen in `schemas_pkg/`) | `model_config = ConfigDict(...)` | 🟡 teilweise (nur `config.py` nutzt `model_config`) |
| `datetime.utcnow()` (29 Vorkommen, davon 27 außerhalb der Migrationen) | `datetime.now(timezone.utc)`, zeitzonenbewusste Spalten | ❌ offen |
| FastAPI 0.104 / Pydantic 2.5 (Ende 2023), `yfinance>=0.2.0` ohne Obergrenze | aktuelle Versionen, Lockfile, `pyproject.toml` | ✅ Versionen angehoben (FastAPI ≥0.128.8, Pydantic ≥2.13.5, yfinance ≥1.8.0, SQLAlchemy ≥2.0.59) mit Hash-Lockfiles (`requirements.txt`/`requirements-dev.txt` via pip-compile); ❌ `pyproject.toml` fehlt weiterhin |
| `logging.basicConfig`, `print` für DB-Fehler, f-String-Logs | strukturierte Logs, Lazy-Formatierung | 🟡 strukturierte Logs vorhanden; `print` nur noch in `migrations/verify_migration.py` (27×) |
| Kein ruff, black, mypy, pre-commit, CI, Dockerfile | Standardwerkzeuge plus Pipeline | 🟡 CI mit Ruff (nur Fehler-Regeln `E9/F63/F7/F82`), pytest, ESLint, Vitest, Build und `pip-audit`/`npm audit` vorhanden; ❌ kein Prettier, kein mypy, kein pre-commit, kein Docker |
| Synchrone Handler plus synchrones yfinance | Hintergrund-Jobs für Datenabruf, Handler lesen nur aus der DB | 🟡 Provider mit Resilienz-Policies; Hintergrund-Jobs fehlen |

### 2.5 Tests (Backend)

**✅ Deutlich verbessert.** 41 Dateien in `tests/` (davon 3 `__init__`/`conftest`), 205 Testfunktionen, alle mit `assert`. `pytest.ini` und `tests/api/conftest.py` mit `TestClient` und Test-DB existieren; kein Test spricht mehr einen laufenden Server per `requests` an. Struktur: `tests/api/` (11 Dateien, u. a. `test_stocks_read`, `test_stocks_write`, `test_integration_calculated_metrics` mit 508 Zeilen) und `tests/unit/` (27 Dateien). Die Debug-Skripte (`debug_env.py`, `quick_test.py`) liegen jetzt in `tools/debug/`. Verbleibend: Die großen Routen (`indices.py`, `stock_data.py`) haben keine dedizierten API-Tests; yfinance wird in den API-Tests nicht durchgängig gemockt.

## 3. Frontend (React 19, Vite, React Query 5, Recharts)

### 3.1 Modularität und Struktur

**Zu große Komponenten (deutlich geschrumpft, aber weiterhin die größten Dateien)**

| Datei | Zeilen (vorher) | `useState` | Problem |
|---|---|---|---|
| `App.js` | 641 (438) | 6 | Router, Layout und Watchlist-/Settings-State in einer Datei; `activeView` durch React Router ersetzt, aber weiterhin Prop-Drilling (`onShowToast` 10×) |
| `StocksSection.js` | 586 (718) | 9 | Container mit Lade-, Filter- und Mutationslogik |
| `stock-detail/SeasonalityTab.js` | 557 (—) | 4 | Tab-Inhalt mit eigener Datenlogik |
| `StockModal.js` | 524 (—) | 14 | Formular- und Lade-Logik gemischt |
| `StockTable.js` | 420 (1.551) | 9 | Jetzt mit `useStockSorting`, `useStockSelection`, `useActionMenu`, `MultiSelectionToolbar`, `TransferModal` |
| `StockChart.js` | 379 (1.261) | 2 | State in `useChartReducer` ausgelagert; Indikator-Toggles weiterhin als `showX`-Booleans im Reducer-State |
| `StockDetailPage.js` | 263 (1.038) | — | Tabs in `stock-detail/` ausgelagert, Datenladen in `useStockDetailData` |

**🟡 Uneinheitliche Ordnerstruktur.** 62 Dateien liegen weiterhin flach in `components/`, dazu Unterordner (`alerts/`, `screener/`, `portfolio/`, `stock-detail/`, `chart/`, `metrics/`, `earnings/`, `investment-check/`). Die Endungen `.js` und `.jsx` sind gemischt (`.jsx` u. a. für `AdminView`, `UnifiedPriceChart`, `RiskAndVwapSection`). CSS liegt teils als `*.module.css` (30 Dateien) neben der Komponente, teils in `styles/components/`; `App.css` hat weiterhin 1.385 Zeilen. Die früher ungenutzten Extraktionen (`useStockSorting`, `useStockSelection`, `useActionMenu`, `MultiSelectionToolbar`, `TransferModal`) werden von `StockTable.js` jetzt tatsächlich importiert.

**🟡 `App.js` (641 Zeilen) ist Router, Layout und State zugleich.** React Router (`react-router-dom` 7) mit `Routes`/`Route`, `useNavigate`, `useParams` und `useSearchParams` ersetzt die zehn `activeView`-Zweige; schwere Views sind per `React.lazy` + `Suspense` + `ErrorBoundary` geladen (11 Lazy-Imports). Watchlists, Einstellungen und Themes liegen weiterhin als lokaler State in `App` und werden per Props durchgereicht; `UIContext` (130 Zeilen) existiert für Toasts/Settings, wird aber nur in 12 Dateien genutzt, während 20 Dateien weiterhin `showToast`/`onShowToast` als Prop führen.

### 3.2 Datenzugriff

- **🟡 Zentraler Helper statt drei Muster:** `apiJson`/`useApiQuery`/`useApiMutation` in `hooks/useApiQuery.js` und `useApi` in `hooks/useApi.js` bündeln Fetch, Fehlertext-Extraktion und React-Query-Cache. Rohes `fetch(` kommt nur noch in 6 Dateien vor (11 Vorkommen, davon 5 in Hooks). Ein `api/`-Modul je Ressource (`api/stocks.js`, `api/alerts.js`) fehlt weiterhin; die Endpunkt-Strings stehen in den Hooks/Komponenten.
- **✅ React Query deklarativ benutzt:** 92 `useQuery`- und 29 `useMutation`-Vorkommen in 30 bzw. 8 Dateien; `fetchQuery` nur noch 1× (in `useApi`). Ergebnisse werden nicht mehr in `useState` kopiert.
- **✅ Query-Key-Factory:** `utils/queryKeys.js` definiert semantische Keys je Ressource (`stocks.detail`, `stocks.priceHistory`, `indices.statistics` u. a.). Der Fallback `['api', url]` in `useApiQuery`/`useApi` bleibt für ad-hoc Aufrufe.
- **✅ Fest verdrahtete Hosts entfernt:** Keine `localhost:8080`/`127.0.0.1:8080`-Fallback-Listen mehr; `config.js` ist die einzige Quelle (`VITE_API_BASE`/`REACT_APP_API_BASE`, Dev `/api` mit Vite-Proxy, Produktion `''`).
- **🟡 N+1 im Browser bleibt:** `useStockData` lädt je Aktie `/stocks/{id}/price-history` (Sparkline) per `apiJson` — bei 50 Aktien rund 50 Requests. Ein Batch-Endpunkt für Sparklines fehlt; der neue `POST /stocks/earnings-batch` zeigt das Muster, ist aber auf Earnings beschränkt. Der Fix `a0b9870` (inkrementelle statt Vollhistorie, `365ea0d`) reduziert die Datenmenge je Request, nicht die Anzahl.
- **✅ Produktions-Build:** `config.js` liefert in Produktion `''` als Basis (FastAPI serviert Build und API vom selben Origin); der Vite-Dev-Proxy leitet `/api` ohne Präfix an `localhost:8000` weiter. `build-frontend.sh` setzt keine API-Basis mehr voraus. `setupProxy.js`/`http-proxy-middleware` sind mit dem Vite-Umstieg entfallen.

### 3.3 Eine Aufgabe je Komponente, Erweiterbarkeit

- **🟡 Chart-Indikatoren:** `StockChart.js` nutzt jetzt `useChartReducer` (242 Zeilen) plus Hooks (`useChartData`, `useChartIndicators`, `useChartEvents`, `useChartExport`, `useFibonacciLevels`, `useSupportResistanceLevels`, `useDivergenceMarkers`, `useCrossoverMarkers`) und Unterkomponenten (`UnifiedPriceChart`, `ChartControls`, `IndicatorTogglesPanel`, `subcharts/*`). Jeder neue Indikator braucht weiterhin einen eigenen State-Eintrag, Toggle und Render-Block; eine Konfigurationsliste (`INDICATORS = [{ id, label, render, subchart }]`) fehlt weiterhin.
- **🟡 Fachlogik in Utils:** `currencyUtils.js` (331 Zeilen) enthält weiterhin Alert-Typen (`getAlertTypesForStock`) neben Währungsformatierung. `formatting.js` (196), `numberFormatting.js` (78) und `currencyUtils.js` bieten weiterhin überlappende Zahlenformatierer.
- **🟡 Doppelte Konstanten:** `ALLOWED_OBSERVATION_REASONS` steht im Backend (`stocks_subrouters/common.py`); eine Frontend-Entsprechung wird nicht mehr unter dem alten Namen geführt, die manuelle Synchronisation ist aber nicht durch generierte Typen ersetzt. Alert-Typen sind weiterhin auf beiden Seiten definiert.
- **❌ Texte:** Deutsche UI-Texte sind fest im JSX, eine i18n-Schicht fehlt weiterhin.

### 3.4 Best Practices und Stand der Technik

| Ist | Aktuell üblich | Status |
|---|---|---|
| Create React App (`react-scripts` 5.0.1, nicht mehr gepflegt) mit React 19 | Vite (oder Next.js), deutlich schnellere Builds | ✅ Vite 8 mit `@vitejs/plugin-react`, Vitest 5; React 19.3.1 |
| JavaScript ohne Typen, `PropTypes` nur in 2 Dateien | TypeScript, Typen aus dem OpenAPI-Schema generiert | ❌ weiterhin 0 `.ts`/`.tsx`-Dateien, `PropTypes` in 2 Dateien |
| Kein Router | React Router oder TanStack Router mit Lazy Routes | ✅ React Router 7 mit `React.lazy` |
| React Query v4, imperativ benutzt | v5 mit `useQuery` / `useMutation` und Query-Key-Factory | ✅ `@tanstack/react-query` 5.108.7, deklarativ benutzt |
| Prop-Drilling für Toasts und Settings | Context bzw. kleiner Store (Zustand) | 🟡 `UIContext` vorhanden, aber `onShowToast` weiterhin in 20 Dateien; kein Zustand |
| 470 Inline-Styles, globale CSS, 17 `!important` | CSS Modules oder Utility-CSS, Design-Tokens | 🟡 37 Inline-Styles (`style={{`), 30 `*.module.css`, 14 `!important`; `App.css` weiterhin 1.385 Zeilen |
| 13 `window.alert` / `confirm`, 25 `console.log` | Einheitliche Dialog- und Toast-Komponenten, Logger | ✅ 1 `window.confirm` (in `useChartExport`), 0 `console.log` |
| Keine Error Boundary, kein `React.lazy` | Error Boundaries je Seite, Code-Splitting | ✅ `ErrorBoundary` je Lazy-Route, 11 Lazy-Imports |
| 148 `aria-` / `role`-Attribute bei rund 60 Komponenten | Systematische Barrierefreiheit (Fokus, Tastatur, Labels) | 🟡 103 `aria-`-Vorkommen in 27 Dateien; systematische Prüfung fehlt weiterhin |
| Nur ESLint `react-app`, kein Prettier | ESLint plus Prettier plus pre-commit | 🟡 ESLint 10 (flat, `--max-warnings=0`) in CI; ❌ kein Prettier, kein pre-commit |

**Tests:** 12 Testdateien (`StockTable`, `SectorComparisonTab`, `IndexOverview`, `EarningsView`, `ErrorBoundary`, `WatchlistSection`, `criticalFlows`, `useApiQuery`, `useChartReducer`, `dataTransforms`, `csvUtils`, `metricLabels`) mit zusammen 39 `it`/`test`-Fällen bei 132 JS/JSX-Dateien und 29 Hooks. Deutlich besser als vorher (4 Dateien), aber weiterhin dünn — Hooks und Formatierer sind die günstigsten Testkandidaten.

## 4. Refactoring: wo es sich lohnt

Priorisiert nach Nutzen im Verhältnis zum Aufwand. Die Priorität-1-Punkte des alten Reviews sind erledigt; die Liste unten ist der neue Stand.

### Priorität 1: klar sinnvoll

1. **Authentifizierung mindestens für `/admin` und alle Schreib-Endpunkte.** Weiterhin der größte offene Punkt: Ohne Auth ist die App nur lokal vertretbar. Kleinster Schritt: API-Key-Dependency für `/admin/*` und `POST/PUT/DELETE` in `indices`, `settings`, `portfolio`.
2. **Doppelte Endpunkte `/stocks/*` vs. `/stock-data/*` auflösen.** Preis-Historie, Fundamentaldaten und deren Refresh existieren weiterhin doppelt. Einen der beiden Pfade als maßgeblich festlegen, den anderen als deprecated markieren oder entfernen (Inventur in `docs/api_route_inventory.md`).
3. **Indikator-Bibliothek konsolidieren.** RSI/MACD/Bollinger existieren weiterhin in `indicators_core.py` und `technical_indicators_service.py`, Stochastik zusätzlich in `calculated_metrics/technical.py`. Ein reines Berechnungspaket (`indicators/`) ohne I/O, das von Chart, Alerts und Kennzahlen genutzt wird.
4. **`extended_data` normalisieren.** Beim Schreiben ein festes Schema (eine Schreibstelle), statt dass jeder Leser `marketCap`/`market_cap`/`financial_ratios.market_cap` und `irWebsite`/`ir_website`/`website` kennt.
5. **Alert-Registry.** Die Evaluatoren in `services/alerts/evaluators_*.py` sind freie Funktionen ohne gemeinsame Schnittstelle. Strategy-Klassen mit `evaluate(alert, market_data)` und Metadaten (Label, Einheit, Bedingungen) vom Backend ausliefern, statt `getAlertTypesForStock` im Frontend zu duplizieren.

### Priorität 2: sinnvoll, sobald an den Stellen gearbeitet wird

6. **`routes/indices.py` (810 Zeilen, 19 Endpunkte, nur 3 mit `response_model`) zerlegen** und `response_model` für `indices.py` (16 offen) und `stock_data.py` (5 offen) ergänzen. Sektor-Aggregation aus dem Handler in `IndexService`/`StatisticsService` verschieben.
7. **Batch-Endpunkt für Sparklines.** `useStockData` lädt je Aktie `/stocks/{id}/price-history`; ein `POST /stocks/sparklines` (Muster: `earnings-batch`) würde die Requests von ~50 auf 1 reduzieren.
8. **SQLAlchemy-2.0-Stil schrittweise einführen:** `select()` statt `db.query` (175 Vorkommen), `Mapped[...]`/`mapped_column` statt `Column(...)` (167), `DeclarativeBase` statt `declarative_base()`. `datetime.utcnow()` (29) durch zeitzonenbewusste Werte ersetzen, `class Config:` (11) durch `ConfigDict`.
9. **Fehlerbehandlung in Services:** 237 `except Exception`, ca. 21 mit `pass`. Verschluckte Fehler loggen oder als Provider-Fehler weitereichen; die zentralen Handler in `core/exceptions.py` sind vorhanden.
10. **Hintergrund-Jobs für Datenabruf.** Handler lesen nur aus der DB; yfinance-Abrufe (inkl. `ticker.info` im Provider) laufen in Jobs. Scheduler als eigener Prozess, damit Alert-Prüfungen bei mehreren Workern nicht mehrfach laufen.
11. **`App.js` (641 Zeilen) entlasten:** Watchlist-/Settings-State in `UIContext` oder einen kleinen Store überführen, `onShowToast`-Prop-Drilling (20 Dateien) abbauen. `StockChart`-Indikatoren als Konfigurationsliste statt `showX`-Booleans im Reducer.

### Priorität 3: Modernisierung, kein dringender Schaden

12. **TypeScript schrittweise einführen** (zuerst API-Typen aus dem OpenAPI-Schema und Utils); aktuell 0 `.ts`/`.tsx`-Dateien.
13. **Tooling vervollständigen:** Prettier, pre-commit, mypy; Ruff-Regelsatz über `E9/F63/F7/F82` hinaus erweitern; `pyproject.toml` als Projektdatei; optionales Dockerfile.
14. **Frontend-Struktur:** 62 flache Dateien in `components/` nach Domäne gruppieren, `.js`/`.jsx` vereinheitlichen, `App.css` (1.385 Zeilen) in Module überführen, Formatierungs-Utils (`formatting.js`, `numberFormatting.js`, `currencyUtils.js`) zusammenführen, i18n-Schicht für UI-Texte.

### Wo ein Refactoring derzeit nicht lohnt

- Kleine, fokussierte Module wie `portfolio`, `investment_check`, `settings`, `screener`-Route, `routes/alerts.py` sowie `hooks/chart/*` und `components/chart/*` sind in Ordnung.
- Die neuen Pakete `services/market_data/`, `services/calculated_metrics/`, `services/alerts/` und `routes/stocks_subrouters/` sind sauber geschnitten; hier lohnt Konsolidierung (Indikatoren, Alert-Registry), kein Neuaufbau.
- Ein Umstieg auf vollständig asynchrones SQLAlchemy bringt bei dieser Lastklasse wenig, solange der yfinance-Abruf aus dem Request-Pfad verschwindet.
