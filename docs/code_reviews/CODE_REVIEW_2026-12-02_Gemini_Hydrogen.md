Die Codebasis umfasst aktuell rund **45.450 Zeilen Produktivcode** (**19.156 Zeilen** Python/FastAPI-Backend in 78 Dateien + **26.296 Zeilen** React-Frontend inkl. CSS in 186 Dateien, zuzüglich **5.688 Zeilen** Tests in 49 Dateien) und besitzt funktional bereits ein sehr breites Feature-Set. Strukturell ist sie historisch gewachsen: Während das FastAPI-Backend bereits eine klare Schichtenarchitektur besitzt und neuere Domänen sauber gekapselt sind, bündeln ältere Kernmodule noch viele Zuständigkeiten in großen Dateien („God Files“).

Im Folgenden findest du das detaillierte Review getrennt nach **Backend** *(überarbeitet auf Basis des originalen FastAPI-Backends unter `backend/`)* und **Frontend**, inklusive Bewertung des technischen Reifegrads („State-of-the-Art“) und einer priorisierten **Refactoring-Empfehlung**.

---

## 1. Backend-Review (`backend/app/*`, FastAPI + SQLAlchemy + PostgreSQL)

### 1.1 Modularität & Struktur
Das Backend umfasst **78 Python-Dateien (19.156 Zeilen)** und besitzt grundsätzlich eine solide Schichtenarchitektur:
* `backend/app/main.py` (146 Zeilen) – FastAPI-Bootstrap, CORS-/NoCache-Middleware, Scheduler-Lifecycle & SPA-Fallback.
* `backend/app/routes/` (11 Domain-Router, u. a. `stocks.py`, `indices.py`, `stock_data.py`, `watchlists.py`, `alerts.py`, `screener.py`, `portfolio.py`, `investment_check.py`, `admin.py`, `settings.py`).
* `backend/app/services/` (38 Service-Module, inkl. modularisiertem `yfinance/`-Paket mit `client.py`, `price_data.py`, `financial_data.py`, `stock_info.py`, `indicators.py`).
* `backend/app/models/__init__.py` (392 Zeilen) – SQLAlchemy-ORM-Modelle.
* `backend/app/schemas.py` (900 Zeilen) – Pydantic-v2-Schemas für Request-/Response-Validierung.
* `backend/app/utils/` & `backend/app/migrations/` – Query-Builder, Formatierungshelfer sowie Alembic-/Migrationsskripte.

**Probleme:**
* **Massive Ungleichverteilung („God Files“) im Route- und Service-Layer:**
  * `backend/app/routes/stocks.py` umfasst **2.629 Zeilen** (fast die Hälfte des gesamten Route-Layers), gefolgt von `indices.py` (**830 Zeilen**) und `stock_data.py` (**635 Zeilen**). Neuere Router wie `investment_check.py` (25 Z.), `portfolio.py` (70 Z.) und `screener.py` (93 Z.) sind dagegen vorbildlich dünn.
  * Bei den Services stechen `calculated_metrics_service.py` (**1.693 Zeilen**), `alert_service.py` (**955 Zeilen**) und `yfinance/price_data.py` (**924 Zeilen**) als sehr große Einzelmodule heraus.
* **Code-Duplikation innerhalb von `stocks.py`:** Die Hilfsfunktionen `_to_int_safe`, `_to_float_safe` sowie das Short-Interest-Merging in `risk_metrics` sind innerhalb von `stocks.py` **dreimal** praktisch identisch inline kopiert (Zeilen 1621, 1800, 2036).

### 1.2 Isolierte Aufgabe je Funktion (Single Responsibility Principle)
* **Positiver Kontrast bei neueren/refaktorierten Domänen:** Screener (`screener.py` → `screener_service.py` + `screener_query_builder.py`), `investment-check` (`investment_check.py` → `InvestmentCheckService`), Market-Breadth (`MarketBreadthService`) und Top/Flops (`IndexService`) delegieren sauber aus dünnen Route-Handlern in testbare Services.
* **SRP-Verletzungen in älteren Route-Handlern:**
  * `backend/app/routes/stocks.py` führt weiterhin umfangreiche Fach-, Transformations- und Aggregationslogik direkt in HTTP-Endpunkten aus (u. a. `list_stocks_performance` Z. 329–508, `get_fundamentals_timeseries` Z. 557–723, `get_stock_peers` Z. 724–950, `bulk_add_stocks` Z. 1270–1441, `get_stock_seasonality` Z. 2228–2347, `update_market_data` Z. 2443–2579).
  * `backend/app/routes/indices.py` berechnet die Sektor-Aggregation (`get_index_sector_breakdown`, Z. 677–754) direkt im Route-Handler statt in `IndexService`/`StatisticsService`.
* **ORM- & Service-Kopplung:** Einige Routen und Services arbeiten direkt mit `Session` + gemischten SQLAlchemy-ORM-Queries, rohem SQL (`text(...)` im Screener) und Dictionary-Manipulationen für `extended_data`-JSON-Blobs.

### 1.3 Erweiterbarkeit, Persistenz & Betrieb
* **Solide Persistenz & Validierung:** Im Gegensatz zu einem In-Memory-Prototyp nutzt das Backend **PostgreSQL + SQLAlchemy** (`database.py`) sowie Alembic-/Migrationsskripte. Eingaben werden über **Pydantic v2** (`schemas.py`) und FastAPI-`Query`-Constraints (z. B. `ge=1, le=1000` in `indices.py:657`) automatisch validiert und erzeugen ein OpenAPI-Schema (`/docs`). *Kleiner Schönheitsfehler:* `main.py:30` führt beim Import weiterhin `Base.metadata.create_all(bind=engine)` parallel zu den expliziten Migrationen aus.
* **Fehlende zentrale Error-Handler in `main.py`:** FastAPI liefert zwar standardmäßig JSON-Fehler (`422` bei Validierung, `500` bei unbehandelten Fehlern), `main.py` registriert aber keine globalen `@app.exception_handler`-Hooks für einheitliches Fehler-Logging und konsistente Domain-Error-Payloads.
* **Security & Betrieb:**
  * **CORS-Fehlkonfiguration:** `main.py:64–70` kombiniert `allow_origins=["*"]` mit `allow_credentials=True`.
  * **Kein Rate-Limiting** (insbesondere kritisch bei Endpunkten, die externe `yfinance`-Requests oder Bulk-Reloads auslösen), **keine Security-Header** (nur `NoCacheMiddleware`) und **keine Auth-/Mandantenschicht** (globales Portfolio/Settings für alle Clients).

### 1.4 Was ist im Backend nicht State-of-the-Art?
* **Kein strukturiertes Logging & fehlendes Tracing:** `main.py` konfiguriert nur einfaches Text-Logging (`logging.basicConfig`) sowie vereinzelte `print()`-Ausgaben (Z. 38–39) – ohne strukturiertes JSON-Logging (`structlog`) und ohne Request-/Correlation-IDs.
* **Synchrones I/O ohne standardisierte Timeouts/Circuit-Breaker:** Route-Handler und `yfinance`-Aufrufe laufen überwiegend synchron (von FastAPI über Threadpools abgewickelt), ohne zentrale Timeout-/Retry-/Circuit-Breaker-Policies für externe Datenquellen.
* **Testabdeckung vorhanden, aber uneinheitlich gepflegt:** Es existieren **39 Testdateien (`test_*.py`, 5.688 Zeilen)** unter `tests/` (Unit- und API-Tests). Einzelne Tests sind jedoch durch Weiterentwicklungen veraltet (z. B. erwartet `tests/test_screener_query_builder.py` noch ein 3-Tupel statt des 4-Tupels von `build_query_parts`).

---

## 2. Frontend-Review (`frontend/src/*`)

### 2.1 Modularität & „Halbfertige Refactorings“
Im Frontend existieren vier massive **God Components**:
* `StockTable.js` (**1.549 Zeilen**)
* `StockChart.js` (**1.251 Zeilen**)
* `CalculatedMetricsTab.js` (**1.121 Zeilen**)
* `StockDetailPage.js` (**1.069 Zeilen**)
* Dazu `StocksSection.js` (718 Z.), `SeasonalityTab.js` (615 Z.) und `App.css` (1.384 Z.).

**Besonders auffällig – ungenutzte Refactoring-Artefakte:**
Im Verzeichnis `frontend/src/hooks/` und `frontend/src/components/` liegen bereits sauber ausgelagerte Module:
* Hooks: `useStockData.js`, `useStockSelection.js`, `useStockSorting.js`, `useActionMenu.js`
* Komponenten: `ActionMenu.jsx`, `MultiSelectionToolbar.jsx`, `DeleteConfirmationModal.jsx`, `TransferModal.jsx`, `StockCard.jsx`, `SortToolbar.jsx`

Eine Prüfung der Importe zeigt jedoch: **Keine einzige dieser 10 Dateien wird irgendwo importiert.** Es handelt sich um toten Code aus einem abgebrochenen Refactoring. `StockTable.js` enthält weiterhin alle Zustände, Portal-Koordinatenberechnungen, Modals, Sortierlogik, Sparkline-Rendering und Performance-Metriken direkt inline.

**Massive Code-Duplikation in `StockChart.js`:**
* Zwischen `CHART_TYPES.LINE` (Zeilen 678–954) und `CANDLESTICK` (Zeilen 956–1148) werden nahezu identische `<ComposedChart>`-Konfigurationen samt allen Overlays (`SMA50`, `SMA200`, `Bollinger`, `VWAP`, `Ichimoku`, `VolumeProfileOverlay`, `ReferenceLine`, `EventMarkers`) zweimal komplett ausgeschrieben.
* Rund 25 `useState`-Variablen plus `localStorage`-Sync und `TIME_PERIODS`-Mappings (die teils redundant auch in `useChartData.js` existieren) blähen die Komponente auf.

### 2.2 Struktur, State-Management & Styling
* **Inkonsistente Ordnerstruktur:** ~50 lose Komponenten liegen flach in `frontend/src/components/`, während neuere Features eigene Unterordner nutzen (`alerts/`, `earnings/`, `investment-check/`, `portfolio/`, `screener/`, `chart/`, `subcharts/`).
* **Kein URL-Routing:** `App.js` steuert Ansichten über React-State (`activeView`, `selectedStock`, `selectedIndex`). Dadurch gibt es kein Deep-Linking, Browser-Zurück/Vor funktioniert nicht und ein Page-Reload verliert den aktuellen Kontext.
* **4 konkurrierende Styling-Systeme parallel:**
  1. Globales `App.css` (1.384 Zeilen)
  2. 18 Einzeldateien unter `styles/components/*.css`
  3. Komponenten-lokale `.css`-Dateien (z. B. `AdminView.css`, `AnalystTab.css`)
  4. CSS Modules (`.module.css`) sowie Inline-Styles (`style={{...}}` in `App.js`, `SectorComparisonTab.js`, `IndexDetailPage.js`).
* **Doppelte UI-Infrastruktur & veraltete Browser-Dialoge:** Ein eigenes Toast-System existiert sowohl in `App.js` als auch in `StocksSection.js`. Gleichzeitig greifen `StockTable.js` (`window.alert`) sowie `PortfolioView.js`, `AdminView.jsx` und `useAlerts.js` (`window.confirm`) noch auf blockierende Browser-Dialoge zurück.

### 2.3 Isolierte Aufgaben & Datenfluss-Best Practices
* **4 konkurrierende Fetch-Patterns:**
  1. `useApi` (`fetchApi` über imperativen `queryClient.fetchQuery`-Aufruf)
  2. `useApiQuery` (deklaratives `useQuery`)
  3. direktes `useQuery`
  4. rohes `fetch()` in `useEffect` (`AdminView.jsx`, `PortfolioView.js`, `ScreenerView.js`, `SectorComparisonTab.js`, `StockTable.js`, `App.js`).
* **React-Query-Anti-Pattern:** Viele Komponenten (`CalculatedMetricsTab`, `AnalystTab`, `SeasonalityTab`, `FundamentalsTimeSeriesTab`, `StockDetailPage`, `EarningsView`) kombinieren manuelle `useState(loading/error)`-Flags mit `useEffect` + `queryClient.fetchQuery(...)`. Damit werden genau die Stärken von React Query (automatisches Caching, Hintergrund-Refetch, Deduplizierung, Abbruch bei Unmount, deklarative Query-Keys) ausgehebelt.
* **N+1-Request-Wasserfälle:**
  * `useChartData.js` lädt Daten sequenziell/gestaffelt statt gebündelt oder parallel (`chart` → `technical-indicators` → `calculated-metrics` → `divergence-analysis`).
  * `EarningsView.js` holt erst bis zu 100 Stocks und feuert danach pro Aktie weitere Requests (`/calendar`, `/extended-data`).
* **Fragile Hook-Synchronisation:** `StockChart.js` synchronisiert den Output von `useChartData` über drei Refs (`previousChartPayloadRef`, `previousChartRangeRef`, `pendingChartRangeRef`) zurück in lokalen `chartData`-State, damit nachfolgende Hooks diesen State mutieren können – ein klassischer Indikator für vermischte Daten- und UI-Zuständigkeiten.

### 2.4 Backend-/Frontend-Verträge (Abgleich mit dem FastAPI-Backend)
* **Entwarnung bei Themes & `/stock-data`:** Die im Express-Port vermuteten Vertragsbrüche bestehen im originalen FastAPI-Backend so nicht – `GET /settings/themes` liefert in `backend/app/routes/settings.py` direkt `list[schemas.ThemePalette]` (Array mit `.variables`), und alle Frontend-Calls unter `/stock-data/{id}/...` treffen auf passende FastAPI-Endpunkte in `backend/app/routes/stock_data.py`.
* **Verbleibende Schwachstelle bei JSON-Blobs (`extended_data`):** Da `extended_data` in der Datenbank als unstrukturiertes JSON abgelegt und im Backend über mehrere Fallback-Pfade (`financial_ratios`, `market_data`, `risk_metrics` vs. flache `yfinance`-Keys) zusammengeführt wird, fehlen zwischen Backend-JSON-Blob und Frontend-Komponenten harte statische Verträge (z. B. gemeinsame TypeScript-Typen aus dem OpenAPI-Schema).

### 2.5 Was ist im Frontend nicht State-of-the-Art?
* **Create React App (`react-scripts@5.0.1`):** Seit 2022 unmaintained; funktioniert mit React 19 + Node 22 aktuell nur über `--legacy-peer-deps` und einen gepinnten `ajv@^8.17.1`-Workaround. State-of-the-Art ist **Vite**.
* **Reines JavaScript ohne TypeScript:** Keine Compile-Time-Prüfung von Props, Chart-Strukturen oder API-Antworten (`PropTypes` wird nur punktuell eingesetzt).
* **React Query v4** (veraltet, aktuell ist v5) und **kaum Tests** (nur 4 kleine Unit-Tests, keine Komponenten-Integrationstests mit MSW oder E2E-Tests).

---

## 3. Ist ein Refactoring sinnvoll – und wo?

**Ja – ein gezieltes, schrittweises Refactoring ist sinnvoll**, um gewachsene God-Files in den älteren Backend-Routen und großen Frontend-Komponenten abzubauen sowie Betrieb/Sicherheit und Daten-Fetching zu modernisieren. Ein „Big-Bang-Rewrite“ wäre unnötig, da zentrale Bausteine (das FastAPI-Schichtenmodell mit Pydantic/SQLAlchemy, die neueren Services wie `screener_service.py` / `investment_check_service.py` sowie die neueren Chart-Subkomponenten) bereits eine gute Basis bieten.

### Priorisierte Refactoring-Roadmap

1. **Priorität 1 – Akute Altlasten & Duplikate bereinigen (hoher Nutzen, geringes Risiko)**
   * In `backend/app/routes/stocks.py` die dreifach kopierten Helfer (`_to_int_safe`, `_to_float_safe`, Short-Interest-Merging) in eine zentrale Hilfsfunktion auslagern.
   * Veraltete Backend-Tests (z. B. `tests/test_screener_query_builder.py`) an die aktuellen Service-Signaturen anpassen.
   * Ungenutzte Frontend-Extraktionen und etwaige Debug-Logs bereinigen.

2. **Priorität 2 – Ältere Backend-Monolithen verschlanken & Betrieb härten**
   * `backend/app/routes/stocks.py` (**2.629 Z.**) nach Sub-Routern/Domänen aufteilen und verbliebene Inline-Logik (`get_stock_peers`, `list_stocks_performance`, `get_fundamentals_timeseries`, `bulk_add_stocks`, `get_stock_seasonality`, `update_market_data`, sowie `get_index_sector_breakdown` in `indices.py`) in Services verschieben.
   * Große Services wie `calculated_metrics_service.py` (1.693 Z.) und `alert_service.py` (955 Z.) modularisieren.
   * `main.py` härten: `allow_origins=["*"]` + `allow_credentials=True` korrigieren, Rate-Limiting (insb. für `yfinance`-Endpunkte), Security-Header, globale `@app.exception_handler` und strukturiertes Logging (inkl. Request-ID) ergänzen; `Base.metadata.create_all` zugunsten sauberer Alembic-Migrationen entfernen.

3. **Priorität 3 – Frontend-God-Components & Data-Fetching modernisieren**
   * **Daten-Layer vereinheitlichen:** Rohe `fetch()`-Aufrufe und `useEffect`+`fetchQuery`-Muster schrittweise auf echte deklarative Custom-Hooks (`useQuery` / `useMutation` mit sauberer Query-Key-Factory und automatischer Invalidierung) umstellen; N+1-Abfragen (z. B. `EarningsView`) über Batch-/Aggregate-Endpunkte ablösen.
   * **`StockChart.js` entschlacken:** Gemeinsame Chart-Overlays (`SMA`, `Bollinger`, `VWAP`, `Ichimoku`, `VolumeProfile`) in eine gemeinsame `<PriceChartOverlays />`-Komponente auslagern, um die Line/Candlestick-Duplikation zu eliminieren; Chart-State in einen Reducer oder Settings-Hook verlagern; `Ref`-Sync-Workaround durch abgeleitete Daten (`useMemo`) ersetzen.
   * **Große UI-Module zerschneiden & Styling vereinheitlichen:** Verbliebene Monolithen aufteilen, browser-blockierende `window.alert`/`window.confirm` durch einen zentralen Dialog-/Toast-Context ersetzen und konsequent auf **eine** Styling-Strategie (CSS Modules + `variables.css` Design-Tokens) konsolidieren.

4. **Priorität 4 – Toolchain & Qualitätssicherung auf State-of-the-Art heben**
   * Migration von CRA 5 auf **Vite** (entfernt `ajv`/`--legacy-peer-deps`-Workarounds und beschleunigt Builds massiv).
   * Schrittweise Einführung von **TypeScript** im Frontend (inkl. Typgenerierung aus dem vorhandenen FastAPI-OpenAPI-Schema `/openapi.json` via `openapi-typescript`).
   * Backend-Testsuite (`tests/`) weiter ausbauen & in CI grün halten sowie Frontend-Komponententests (z. B. mit MSW) ergänzen.
