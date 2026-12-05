# Code-Review: Stock-Watchlist

Stand: Commit `5783a90` (main). Grundlage: statische Analyse des Quellcodes (Backend ca. 20.400 Zeilen Python, Frontend ca. 27.600 Zeilen JS/CSS). Der Code wurde gelesen und vermessen, aber nicht ausgeführt; Aussagen zum Laufzeitverhalten sind aus dem Code abgeleitet und als solche markiert.

## 1. Gesamtbild

| Bereich | Bewertung | Kernaussage |
|---|---|---|
| Backend-Struktur | mittel | Schichten (routes / services / models / schemas) existieren, werden aber vor allem in `routes/stocks.py` nicht eingehalten |
| Backend-Erweiterbarkeit | schwach bis mittel | Neue Alert-Typen, Kennzahlen oder Datenquellen erfordern Änderungen an vielen Stellen |
| Frontend-Struktur | mittel | Hooks und Chart-Unterkomponenten sind ein guter Anfang, vier bis fünf Komponenten sind weiterhin zu groß |
| Frontend-Datenzugriff | schwach | Drei konkurrierende Fetch-Muster, kein API-Client, React Query wird nur als Cache benutzt |
| Tests | schwach | Viele „Tests“ sind Debug-Skripte oder brauchen einen laufenden Server; Frontend hat 4 Testdateien |
| Tooling / Betrieb | schwach | Kein CI, kein Linter/Formatter, kein Docker, kein funktionierendes Migrationssystem, keine Authentifizierung |

Frühere Audits liegen in `docs/code_reviews/`. Einiges daraus ist umgesetzt (yfinance-Paket aufgeteilt, StockChart von 2.886 auf 1.261 Zeilen, Cache-Module getrennt). Die größten strukturellen Probleme bestehen weiter.

## 2. Backend (FastAPI, SQLAlchemy, yfinance)

### 2.1 Modularität und Struktur

**`routes/stocks.py` ist ein God-Module (2.629 Zeilen, 28 Endpunkte).**
- 48 direkte `db.query`-Aufrufe und 63 `except Exception`-Blöcke in der Routing-Schicht.
- Enthält Geschäftslogik, die in Services gehört: Peer-Vergleich (`get_stock_peers`, 239 Zeilen), `get_stock_detailed` (218), `get_stock_with_calculated_metrics` (213), `list_stocks_performance` (177), `bulk_add_stocks` (165), `get_fundamentals_timeseries` (161), `update_market_data` (134).
- Thematisch gemischt: CRUD, Suche, Fundamentaldaten, Saisonalität, Peers, Analysten, Benchmark, Datenqualität, Cache-Steuerung.
- Modulglobaler Zustand (`_indicator_refresh_tracker` plus `Lock`) liegt in der Route-Datei.
- Der erste Endpunkt steht vor der `logger`-Definition und legt einen eigenen Logger `analyst_debug` an.

**Überlappende Endpunkte zwischen `stocks.py` und `stock_data.py`.**
Preis-Historie, Fundamentaldaten und deren Refresh existieren doppelt:
`/stocks/{id}/price-history` und `/stock-data/{id}/price-history`, `/stocks/{id}/fundamentals` und `/stock-data/{id}/fundamentals`, `/stocks/{id}/price-history/refresh` und `/stock-data/{id}/refresh-history`. Es ist nicht erkennbar, welcher Endpunkt der maßgebliche ist.

**Indikator-Berechnung ist über vier Module verteilt.**
`indicators_core.py`, `technical_indicators_service.py`, `calculated_metrics_service.py` (1.693 Zeilen) und `yfinance/indicators.py` enthalten jeweils RSI-, MACD-, Bollinger-, Stochastik- oder ATR-Varianten. `stocks.py` importiert RSI/MACD zusätzlich unter Alias (`ta_calculate_rsi`). Eine einzige Quelle pro Indikator fehlt.

**Service-Schicht ohne einheitliches Muster.**
- Mischung aus Klassen mit DB-Session (`StockService`, `AlertService`), Modulen mit freien Funktionen und Fassaden (`yfinance_service.py`, `cache_service.py` als reine Re-Exporte).
- `StockQueryService` wirft `HTTPException`: Die Service-Schicht kennt damit das Web-Framework.
- `services/__init__.py` ist leer, es gibt keine definierte öffentliche Schnittstelle; 46 Importe stehen innerhalb von Funktionen, was auf Zirkelabhängigkeiten oder Workarounds hindeutet.

**Modelle und Schemas je in einer Datei.**
`models/__init__.py` (14 Klassen, 365 Zeilen) und `schemas.py` (94 Klassen, 863 Zeilen) sollten nach Domäne aufgeteilt werden (stock, watchlist, alert, index, portfolio, admin).

**Repository-Hygiene.**
`tools/` (9 `check_*`-Skripte), `scripts/`, `backend/app/scripts/`, `examples/` und `tests/` enthalten überlappende Einmal- und Debug-Skripte. `data/sample_data` mit mehreren Tausend Zeilen JSON liegt im Repo.

### 2.2 Eine Aufgabe je Funktion

Funktionen über 150 Zeilen (Auswahl):

| Funktion | Zeilen | Vermischte Aufgaben |
|---|---|---|
| `yfinance/price_data.get_chart_data` | 512 | Laden, Periodenlogik, Resampling, Indikatoren, Events, JSON-Bereinigung |
| `statistics_service.calculate_index_statistics` | 272 | Datenbeschaffung und rund zehn verschiedene Kennzahlen |
| `screener_query_builder.build_query_parts` | 259 | Ein Block je Filter, SQL per String-Verkettung |
| `routes/stocks.get_stock_peers` | 239 | Peer-Suche, Kennzahl-Fallbacks, Performance, Sparkline, Mock-Daten |
| `calculated_metrics_service.calculate_all_metrics` | 233 | Orchestrierung aller drei „Phasen“ in einer Funktion |
| `financial_data.get_stock_calendar_and_earnings` | 222 | Abruf, Parsen vieler yfinance-Formate, Normalisierung |
| `routes/stocks.get_stock_detailed` | 218 | Watchlist-Kontext, Cache, Fallback-Fetch, Merge, Antwortaufbau |

Typische Symptome im Detail:
- `_get_latest_stock_data` liest Preis, liest Cache, baut das Schema und ruft unter Umständen zusätzlich yfinance auf, inklusive dreifach verschachtelter `try/except`.
- `get_stocks` enthält denselben Block zur Ermittlung der IR-Website zweimal (Batch und „Fallback“).
- `get_stock_detailed` prüft per `getattr(cache_service, 'get_cached_extended_data')`, ob eine Methode der eigenen Klasse existiert, und loggt `dir(cache_service)`. Das ist stehen gebliebener Debug-Code.

### 2.3 Erweiterbarkeit

- **Alerts:** `AlertService` (955 Zeilen) verteilt 16 Alert-Typen über eine `if/elif`-Kette und hat fast jede Prüfung doppelt (`_check_x_alert` und `_check_x_alert_optimized`). Ein neuer Typ bedeutet Änderungen an mindestens vier Stellen im Backend plus Frontend (`currencyUtils.getAlertTypesForStock`). Besser: Registry bzw. Strategy-Klassen je Typ mit einer gemeinsamen Schnittstelle `evaluate(alert, market_data)`.
- **Datenquelle:** yfinance ist fest verdrahtet. Routen importieren 13 yfinance-Funktionen direkt, die Admin-Ansicht setzt `data_source="yfinance"` als Konstante. Ein `MarketDataProvider`-Interface fehlt, eine zweite Quelle wäre nur mit großem Umbau möglich.
- **Asset-Typen:** Das Enum `AssetType` kennt ETF, Bond und Crypto; Routen und Services sind aber getrennt für Stocks und Indizes geschrieben (`historical_price_service` gegenüber `asset_price_service`).
- **Screener:** Jeder Filter ist ein eigener handgeschriebener SQL-Block. Parameter werden gebunden (kein offensichtliches Injection-Risiko), eine deklarative Filterdefinition würde neue Filter jedoch auf eine Zeile reduzieren.
- **Untypisierter JSON-Cache:** `extended_data` wird mit wechselnden Schlüsseln gelesen (`marketCap` / `market_cap` / `financial_ratios.market_cap`, `irWebsite` / `ir_website` / `website`). Ohne normalisiertes Schema beim Schreiben muss jeder Leser alle Varianten kennen.

### 2.4 Best Practices und Korrektheit

**Kritisch**
- **Mock-Daten in Produktionsendpunkten:** `/stocks/{id}/peers` liefert erfundene Peers („Sector Peer 1“, Ticker `PEER1`) samt erfundener Kursreihe, wenn keine echten Werte vorliegen. Das Flag `used_mock` wird mitgeliefert, in einer Finanzanwendung sollte der Endpunkt aber leer antworten.
- **Keine Authentifizierung**, auch nicht für `/admin` (Asset-CRUD, Archivierung, Bulk-Reload). Zusammen mit `allow_origins=["*"]` und `allow_credentials=True` ist das nur lokal vertretbar.
- **Kein funktionierendes Migrationssystem:** `alembic.ini` verweist auf ein Verzeichnis `alembic/`, das nicht existiert. Migrationen sind eigene Skripte in `backend/app/migrations/` ohne Versionstabelle, parallel läuft `Base.metadata.create_all` beim Import von `main.py`.
- **Fehlerbehandlung:** rund 290 `except Exception` im Backend, mindestens 20 davon mit direktem `pass`. Fehler werden verschluckt, statt geloggt oder weitergereicht; ein zentraler Exception-Handler fehlt.

**Wichtig**
- **N+1-Abfragen:** `get_stocks` ruft `_get_latest_stock_data` pro Aktie auf (2 bis 3 Queries plus möglicher yfinance-Aufruf), `admin._asset_item` macht zwei Queries je Asset, `get_stock_peers` zwei je Peer und lädt ohne Treffer alle Aktien.
- **Externe Aufrufe im Request-Pfad:** yfinance wird synchron in Handlern aufgerufen, ohne erkennbare Timeouts, Retries oder Rate-Limits. Laut eigenem Audit bestehen weiter `.info`-Aufrufe (langsamster yfinance-Pfad).
- **In-Memory-Cache:** `SimpleCache` hat keine Größenbegrenzung, keine Sperre und kein aktives Aufräumen; `invalidate_chart_cache` tut nichts außer loggen. Der Cache gilt je Prozess und ist bei mehreren Workern inkonsistent.
- **Scheduler im Web-Prozess:** APScheduler startet in jedem Uvicorn-Worker, bei mehr als einem Worker laufen Alert-Prüfungen mehrfach.
- **Konfiguration:** `load_dotenv` an zwei Stellen und `os.getenv` verstreut, obwohl `pydantic-settings` installiert ist. Zugangsdaten `postgres:postgres` sind als Default im Code.
- **API-Verträge:** `stock_data.py` (1 von 12), `indices.py` (1 von 19) und `screener.py` (0 von 2) haben fast keine `response_model`; viele Antworten sind `Dict[str, Any]`. Das OpenAPI-Schema ist dadurch für Client-Generierung unbrauchbar.
- **ORM-Missbrauch:** In `get_stocks` werden transiente `StockModel`-Instanzen aus Dicts gebaut und mit Fremdattributen (`watchlist_id`, `latest_data`) versehen, damit das Response-Schema passt. Dafür sind DTOs gedacht.

**Nicht mehr Stand der Technik**

| Ist | Aktuell üblich |
|---|---|
| `@app.on_event("startup")` | `lifespan`-Context-Manager |
| `declarative_base()` aus `sqlalchemy.ext`, `Column(...)`, `db.query(...)` | `DeclarativeBase`, `Mapped[...]` / `mapped_column`, `select()` (SQLAlchemy-2.0-Stil) |
| Pydantic `class Config:` (20 Vorkommen) | `model_config = ConfigDict(...)` |
| `datetime.utcnow()` (55 Vorkommen) | `datetime.now(timezone.utc)`, zeitzonenbewusste Spalten |
| FastAPI 0.104 / Pydantic 2.5 (Ende 2023), `yfinance>=0.2.0` ohne Obergrenze | aktuelle Versionen, Lockfile (uv oder poetry), `pyproject.toml` |
| `logging.basicConfig`, `print` für DB-Fehler, f-String-Logs | strukturierte Logs, Lazy-Formatierung |
| Kein ruff, black, mypy, pre-commit, CI, Dockerfile | Standardwerkzeuge plus Pipeline |
| Synchrone Handler plus synchrones yfinance | Hintergrund-Jobs für Datenabruf, Handler lesen nur aus der DB |

### 2.5 Tests (Backend)

- 38 Dateien in `tests/`, davon 7 ohne `def test_`-Funktion und 23 ohne ein einziges `assert` (Debug- und Ausgabeskripte wie `debug_env.py`, `quick_test.py`).
- 8 Dateien sprechen per `requests` einen laufenden Server auf `localhost:8000` an.
- Dateinamen wie `test_endpoints_stock-data.py` sind nicht importierbar; `pytest.ini` und `conftest.py` mit Fixtures (Test-DB, gemocktes yfinance) fehlen.
- Echte Unit-Tests gibt es in `tests/unit_tests/` (6 Dateien) und für einzelne Utils. Die großen Routen sind mangels Service-Schicht kaum isoliert testbar.

## 3. Frontend (React 19, Create React App, React Query 4, Recharts)

### 3.1 Modularität und Struktur

**Zu große Komponenten**

| Datei | Zeilen | `useState` | Problem |
|---|---|---|---|
| `StockTable.js` | 1.551 | 16 | Tabelle, Sortierung, Mehrfachauswahl, Transfer, Löschen, Sparkline- und Extended-Data-Laden, Kontextmenü in einer Komponente |
| `StockChart.js` | 1.261 | 43 | Über 20 einzelne `showX`-Booleans, Fibonacci, Support/Resistance, Volume Profile, Export |
| `CalculatedMetricsTab.js` | 1.187 | 7 | 95 Inline-Styles, viele Karten in einer Datei |
| `StockDetailPage.js` | 1.038 | 14 | Seite, Datenladen und Tab-Inhalte gemischt |
| `StocksSection.js` | 718 | 13 | Container mit Lade-, Filter- und Mutationslogik |

**Uneinheitliche Ordnerstruktur.** 61 Dateien liegen flach in `components/`, nur neuere Features haben Unterordner (`alerts/`, `screener/`, `portfolio/`). Dateiendungen `.js` und `.jsx` sind gemischt, CSS liegt teils neben der Komponente, teils in `styles/components/`, dazu `App.css` mit 1.384 Zeilen. Vorhandene Extraktionen (`hooks/useStockSorting`, `useStockSelection`, `useActionMenu`, `MultiSelectionToolbar`, `TransferModal`) werden von `StockTable.js` nicht importiert; Auswahl-, Transfer- und Menülogik ist dort erneut implementiert.

**`App.js` ist Router, Store und Layout zugleich (438 Zeilen).**
- Navigation über `activeView`-State mit zehn `activeView === '…'`-Zweigen. Es gibt keine URLs, keinen Zurück-Button, keine Deep-Links und kein Code-Splitting.
- Watchlists, Einstellungen, Themes und Toasts liegen als lokaler State in `App` und werden per Props durchgereicht (`showToast` bzw. `onShowToast` in fast jeder Komponente).

### 3.2 Datenzugriff

- **Drei parallele Muster:** rohes `fetch` in Komponenten (27 Dateien enthalten `fetch(`), `useApi().fetchApi` (imperativ über `queryClient.fetchQuery`) und `useApiQuery` / `useQuery`. Ein zentrales API-Modul (`api/stocks.js`, `api/alerts.js`) fehlt.
- **React Query wird meist nur als Cache benutzt:** Ergebnisse von `fetchQuery` werden in `useState` kopiert (z. B. `loadWatchlists` in `App.js`). Dadurch entfallen automatische Aktualisierung, Lade- und Fehlerzustände; Mutationen laufen ohne `useMutation`.
- **Uneinheitliche Query-Keys:** teils `['api', url]`, teils semantisch (`['index-statistics', ticker]`). Gezielte Invalidierung ist so kaum möglich.
- **Fest verdrahtete Hosts:** `useIndexStatistics` und `useIndexSectorBreakdown` umgehen `config.js` und probieren nacheinander `localhost:8000`, `127.0.0.1:8000`, `localhost:8080`, `127.0.0.1:8080`.
- **N+1 im Browser:** `StockTable` lädt je Zeile `/stock-data/{id}` (Sparkline) und `/stocks/{id}/detailed`. Bei 50 Aktien sind das rund 100 Requests; ein Batch-Endpunkt fehlt.
- **Produktions-Build (aus dem Code abgeleitet, nicht getestet):** `API_BASE` ist standardmäßig `/api`; das Backend hat aber kein `/api`-Präfix, und `build-frontend.sh` setzt `REACT_APP_API_BASE` nicht. Ein leerer Wert fällt wegen `|| '/api'` ebenfalls auf `/api` zurück. Der von FastAPI ausgelieferte Build dürfte seine API daher nicht erreichen. Sauberer wäre ein `/api`-Präfix im Backend.
- `setupProxy.js` nutzt `http-proxy-middleware`, das nicht in `package.json` steht (nur transitiv über react-scripts).

### 3.3 Eine Aufgabe je Komponente, Erweiterbarkeit

- **Chart-Indikatoren:** Jeder neue Indikator braucht einen eigenen `useState`, Toggle, Datenzweig und Render-Block in `StockChart.js`. Eine Konfigurationsliste (`INDICATORS = [{ id, label, render, subchart }]`) mit `useReducer` würde das auf einen Eintrag reduzieren.
- **Fachlogik in Utils falsch verortet:** `currencyUtils.js` enthält auch Alert-Typen, Labels und Einheiten. `formatting.js`, `numberFormatting.js` und `currencyUtils.js` bieten überlappende Zahlenformatierer (`formatNumber`, `formatDisplayNumber`, `formatCompactNumber`, `formatCompactDisplayNumber`).
- **Doppelte Konstanten:** `OBSERVATION_REASON_LABELS` im Frontend und `ALLOWED_OBSERVATION_REASONS` im Backend werden von Hand synchron gehalten; Alert-Typen ebenso.
- **Texte:** Deutsche UI-Texte sind fest im JSX, eine i18n-Schicht fehlt.

### 3.4 Best Practices und Stand der Technik

| Ist | Aktuell üblich |
|---|---|
| Create React App (`react-scripts` 5.0.1, nicht mehr gepflegt) mit React 19 | Vite (oder Next.js), deutlich schnellere Builds |
| JavaScript ohne Typen, `PropTypes` nur in 2 Dateien | TypeScript, Typen aus dem OpenAPI-Schema generiert |
| Kein Router | React Router oder TanStack Router mit Lazy Routes |
| React Query v4, imperativ benutzt | v5 mit `useQuery` / `useMutation` und Query-Key-Factory |
| Prop-Drilling für Toasts und Settings | Context bzw. kleiner Store (Zustand) |
| 470 Inline-Styles, globale CSS, 17 `!important` | CSS Modules oder Utility-CSS, Design-Tokens (ansatzweise in `variables.css`) |
| 13 `window.alert` / `confirm`, 25 `console.log` | Einheitliche Dialog- und Toast-Komponenten, Logger |
| Keine Error Boundary, kein `React.lazy` | Error Boundaries je Seite, Code-Splitting |
| 148 `aria-` / `role`-Attribute bei rund 60 Komponenten | Systematische Barrierefreiheit (Fokus, Tastatur, Labels) |
| Nur ESLint `react-app`, kein Prettier | ESLint plus Prettier plus pre-commit |

**Tests:** 4 Testdateien (`StockTable`, `SectorComparisonTab`, `csvUtils`, `metricLabels`) bei rund 60 Komponenten und 24 Hooks. Hooks und Formatierer sind die günstigsten Testkandidaten.

## 4. Refactoring: wo es sich lohnt

Priorisiert nach Nutzen im Verhältnis zum Aufwand.

### Priorität 1: klar sinnvoll

1. **`routes/stocks.py` zerlegen.** Router nach Thema trennen (`stocks_crud`, `stocks_search`, `stocks_fundamentals`, `stocks_analysis`, `stocks_market_data`) und Logik in Services verschieben (`PeerService`, `StockDetailService`, `PerformanceService`). Routen sollten nur validieren, den Service aufrufen und das Schema zurückgeben. Dabei die Dubletten zu `stock_data.py` entfernen und Mock-Peers streichen.
2. **Zentraler Frontend-API-Client.** Ein Modul je Ressource, darauf aufbauend Hooks mit `useQuery` / `useMutation`. Rohes `fetch` aus Komponenten und die Host-Fallback-Listen entfernen, `/api`-Präfix zwischen Dev und Produktion vereinheitlichen.
3. **Alert-Engine als Registry.** Ein Evaluator je Typ, die doppelten `_optimized`-Varianten zusammenführen, Alert-Typ-Metadaten (Label, Einheit, Bedingungen) vom Backend ausliefern statt im Frontend zu duplizieren.
4. **Fundament:** Alembic korrekt einrichten und `create_all` entfernen, `Settings`-Klasse mit `pydantic-settings`, zentraler Exception-Handler, CI mit ruff, pytest und ESLint. Auth mindestens für `/admin`, falls die App nicht rein lokal bleibt.

### Priorität 2: sinnvoll, sobald an den Stellen gearbeitet wird

5. **`StockTable.js` und `StockChart.js` aufteilen.** Vorhandene Hooks tatsächlich einsetzen, Indikator-Konfiguration statt 20 Booleans, Batch-Endpunkt für Sparklines und Kennzahlen.
6. **Indikator-Bibliothek konsolidieren.** Ein reines Berechnungspaket (`indicators/`) ohne I/O, das von Chart, Alerts und Kennzahlen genutzt wird. `calculated_metrics_service.py` nach Phase aufteilen (basic, valuation, risk).
7. **`get_chart_data` (512 Zeilen) in Pipeline-Schritte teilen:** laden, resamplen, Indikatoren, Events, serialisieren.
8. **Market-Data-Provider-Interface** um yfinance, mit Timeouts, Retries und normalisiertem `extended_data`-Schema. Datenabruf in Hintergrund-Jobs, der Scheduler als eigener Prozess.
9. **Routing im Frontend** (React Router) und Kontext für Toasts und Settings, um `App.js` zu entlasten.
10. **Testsuite bereinigen:** Debug-Skripte nach `tools/` verschieben oder löschen, `conftest.py` mit Test-DB und gemocktem yfinance, Server-abhängige Tests auf `TestClient` umstellen.

### Priorität 3: Modernisierung, kein dringender Schaden

11. Migration von CRA auf Vite, danach schrittweise TypeScript (zuerst API-Typen und Utils).
12. SQLAlchemy-2.0-Stil, `lifespan`, `ConfigDict`, zeitzonenbewusste Datumswerte, Versionen anheben und pinnen.
13. `models` und `schemas` nach Domäne aufteilen, Formatierungs-Utils zusammenführen, Inline-Styles abbauen.

### Wo ein Refactoring derzeit nicht lohnt

- Kleine, fokussierte Module wie `portfolio`, `investment_check`, `settings`, `screener`-Route, `routes/alerts.py` sowie `hooks/chart/*` und `components/chart/*` sind in Ordnung.
- Ein Umstieg auf vollständig asynchrones SQLAlchemy bringt bei dieser Lastklasse wenig, solange der yfinance-Abruf aus dem Request-Pfad verschwindet.
- Ein kompletter Neuaufbau ist nicht nötig; die Schichten sind angelegt und müssen konsequent genutzt werden.
