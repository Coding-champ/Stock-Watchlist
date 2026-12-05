Die Codebasis umfasst rund **33.800 Zeilen** (Frontend + Node.js-Backend) und besitzt funktional bereits ein sehr breites Feature-Set. Strukturell ist sie jedoch stark historisch gewachsen: Fachliche Logik, Datenhaltung, API-Transport und UI-Rendering sind in wenigen übergroßen Monolithen („God Files“) gebündelt, während begonnene Modularisierungen teilweise unvollendet liegen geblieben sind.

Im Folgenden findest du das detaillierte Review getrennt nach **Backend** und **Frontend**, inklusive Bewertung des technischen Reifegrads („State-of-the-Art“) und einer priorisierten **Refactoring-Empfehlung**.

---

## 1. Backend-Review (`server.js`, `server/*.js`)

### 1.1 Modularität & Struktur
Das gesamte Backend besteht faktisch aus nur **vier Dateien**:
* `server.js` (46 Zeilen) – schlanker Express-Bootstrap & SPA-Fallback.
* `server/routes.js` (**1.851 Zeilen**) – sämtliche REST-Endpunkte in einer einzigen Funktion `buildRouter()`.
* `server/store.js` (**1.670 Zeilen**) – Seed-Daten, synthetische Generatoren, CSV-Parsing, Yahoo-Finance-Client, DTO-Mapping und In-Memory-Zustand.
* `server/indicators.js` (**1.084 Zeilen**) – mathematische Indikatoren, Chart-Geometrie, Bewertungs-Heuristiken, Saisonalität und Index-Statistiken.

**Probleme:**
* **Fehlende Schichtenarchitektur:** Es gibt keine Trennung in `routes/` (HTTP-Layer), `services/` (Fachlogik), `repositories/` (Datenzugriff) und `schemas/` (Validierung/DTOs).
* **Domänen-Vermischung in `routes.js`:** Ein einziger Closure-Block beherbergt Watchlists, Stocks, Chartdaten, Screener, Alerts, Portfolio, Investment-Check, Indizes, Admin und Settings.
* **Duplikation zwischen Dateien:** Das `THEMES`-Objekt existiert doppelt und redundant in `server/routes.js` und `server/store.js`.

### 1.2 Isolierte Aufgabe je Funktion (Single Responsibility Principle)
* **`server/routes.js` verletzt SRP massiv:** Route-Handler übernehmen nicht nur Request/Response-Handling, sondern auch komplexe Fach- und Rechenlogik direkt inline:
  * Der Screener-Endpunkt wertet über 30 Filterbedingungen direkt im Handler aus.
  * `investment-check` orchestriert ~130 Zeilen Scoring- und Analyse-Logik im Route-Handler.
  * Market-Breadth inkl. McClellan-Oszillator, Top/Flops, Peer-Auswahl und Sektor-Aggregation laufen direkt in HTTP-Callbacks statt in testbaren Domain-Services.
* **`server/store.js` ist ein God-Singleton:** Er lädt synchron CSV-Dateien (`fs.readFileSync`), generiert synthetische Kurse, ruft externe Yahoo-APIs per `fetch` ab, serialisiert DTOs (`serializeStock`, `getStockDetailed`) und verwaltet mutablen In-Memory-Zustand.
* **`server/indicators.js` (positiver Kontrast mit Einschränkung):** Die Funktionen sind mathematisch sauber isoliert (pure functions ohne Express-/Store-Abhängigkeit). Allerdings mischt die Datei sechs unterschiedliche Domänen (Standard-Indikatoren, Chart-Muster wie Fibonacci/S&R/Divergenzen, Volume-Profile, Fundamental-Scoring, Saisonalität und Korrelationsmatrix).

### 1.3 Erweiterbarkeit & Best Practices
* **Keine Persistenz-Abstraktion:** Durch direkte Zugriffe auf In-Memory-`Map`/`Array`-Strukturen gehen Watchlists, Alerts, Portfolio-Bestände und Settings bei jedem Neustart verloren. Außerdem wird `SHARED_TRADING_DATES` einmalig beim Modul-Load eingefroren – laufende Server altern also nicht mit dem Kalender mit. Ein Austausch durch SQLite/PostgreSQL erfordert aktuell Eingriffe quer durch das gesamte Backend.
* **Fehlende Eingabevalidierung:** Es gibt weder `zod`/`joi` noch ein einheitliches Request-Parsing. Fehlerhafte Query-Parameter wie `?rsi_min=abc` werden still zu `NaN` (Vergleiche wie `< NaN` liefern `false` und deaktivieren Filter lautlos), negative `limit`-Werte führen zu unerwarteten `.slice()`-Effekten.
* **Express-4-Async-Risiko & fehlende Error-Middleware:** Mehrere `async`-Handler (`/stocks/search/:query`, `POST /stocks`, `POST /stocks/bulk-add`, `POST /portfolio/holdings`, `POST /investment-check`, `POST /admin/assets/import`) haben keine globale Fehlerbehandlung. `server.js` definiert keine Express-Error-Middleware `(err, req, res, next)` – abgelehnte Promises oder JSON-Parse-Fehler werden nicht einheitlich als JSON-Fehler abgefangen.
* **Security & Betrieb:** Kein Rate-Limiting (insbesondere kritisch bei Endpunkten, die externe Yahoo-Requests auslösen), keine Sicherheits-Header (`helmet`), keine Mandanten-/Auth-Schicht (globales Portfolio/Settings für alle Clients).

### 1.4 Was ist im Backend nicht State-of-the-Art?
* **Reines CommonJS-JavaScript ohne TypeScript:** Keine statische Typsicherheit, keine gemeinsamen API-Verträge (OpenAPI/Zod) mit dem Frontend.
* **Kein strukturiertes Logging** (`pino`/`winston`) und keine Request-IDs/Korrelation.
* **Null automatisierte Backend-Tests:** Weder Unit-Tests für `indicators.js` (obwohl dort hochkritische Finanzmathematik steckt) noch API-Integrationstests (`supertest` / `node --test`).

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

### 2.4 Konkrete Frontend-/Backend-Vertragsbrüche (reale Bugs in der Codebasis)
Durch die fehlende gemeinsame Typisierung zeigen sich bereits konkrete Brüche zwischen Frontend und Backend:
1. **Theme-Umschaltung defekt:** `GET /api/settings/themes` liefert `{ themes: { default: {...}, orange: {...} } }` (Objekt-Wrapper), `App.js` (Z. 104, 113) und `AppHeader.js` (Z. 73) erwarten jedoch ein Array (`themes.find(...)`, `themes.map(...)`) mit einem `.variables`-Feld.
2. **Nicht existierender Endpunkt:** `StockTable.js:423` und `StockDetailPage.js:192` rufen `/api/stock-data/:id?limit=...` auf – diesen Endpunkt gibt es in `server/routes.js` nicht (dort existieren nur `/stock-data/:id/chart`, `/technical-indicators` usw.).
3. **Schema-Mismatch bei `extended_data`:** `StockDetailPage.js` liest tief verschachtelte Felder (`extendedData.financial_ratios.gross_margins`, `balance_sheet.*`, `price_data.*`), während das Backend unter `/stocks/:id/detailed` überwiegend flache Felder in `extended_data` liefert. Zudem enthält `StockDetailPage.js` verbliebene Debug-`console.log`-Ausgaben.

### 2.5 Was ist im Frontend nicht State-of-the-Art?
* **Create React App (`react-scripts@5.0.1`):** Seit 2022 unmaintained; funktioniert mit React 19 + Node 22 aktuell nur über `--legacy-peer-deps` und einen gepinnten `ajv@^8.17.1`-Workaround. State-of-the-Art ist **Vite**.
* **Reines JavaScript ohne TypeScript:** Keine Compile-Time-Prüfung von Props, Chart-Strukturen oder API-Antworten (`PropTypes` wird nur punktuell eingesetzt).
* **React Query v4** (veraltet, aktuell ist v5) und **kaum Tests** (nur 4 kleine Unit-Tests, keine Komponenten-Integrationstests mit MSW oder E2E-Tests).

---

## 3. Ist ein Refactoring sinnvoll – und wo?

**Ja – ein gezieltes, schrittweises Refactoring ist hier sehr sinnvoll**, weil die Codebasis bereits an Wartungsgrenzen stößt (tote Extraktionen neben 1.500-Zeilen-Dateien, API-Schema-Abweichungen, N+1-Loads). Ein kompletter „Big-Bang-Rewrite“ wäre allerdings unnötig riskant, da zentrale Teile (z. B. die Pure-Functions in `server/indicators.js` oder die neueren Chart-Subkomponenten unter `components/chart/` und `components/subcharts/`) fachlich eine gute Basis haben.

### Priorisierte Refactoring-Roadmap

1. **Priorität 1 – Vertragsbugs & Altlasten sofort bereinigen (hoher Nutzen, geringes Risiko)**
   * Theme-API-Format zwischen `server/routes.js` und `App.js`/`AppHeader.js` angleichen, doppeltes `THEMES` konsolidieren.
   * Fehlerhafte Calls auf `/stock-data/:id` und Schema-Abweichungen in `StockDetailPage.js` beheben, `console.log`-Reste entfernen.
   * Die 10 ungenutzten Table-Module sauber in `StockTable.js` aktivieren, damit keine Schein-Architektur im Repo liegt.

2. **Priorität 2 – Backend in klare Schichten aufteilen**
   * `server/routes.js` nach Domänen splitten (`routes/stocks.js`, `routes/watchlists.js`, `routes/portfolio.js`, `routes/screener.js`, `routes/indices.js`, `routes/alerts.js`, `routes/admin.js`).
   * Inline-Logik (Screener-Filterung, Market-Breadth, Investment-Check, Top/Flops) aus den Route-Handlern in reine Service-Module extrahieren.
   * Globale Express-Error-Middleware + Async-Wrapper + Input-Validierung (z. B. `zod`) einführen.
   * `server/store.js` über ein Repository-Interface entkoppeln, damit Seed-/CSV-/Yahoo-Daten und persistenter Speicher (SQLite/PostgreSQL) austauschbar werden.

3. **Priorität 3 – Frontend-God-Components & Data-Fetching modernisieren**
   * **Daten-Layer vereinheitlichen:** Rohe `fetch()`-Aufrufe und `useEffect`+`fetchQuery`-Muster schrittweise auf echte deklarative Custom-Hooks (`useQuery` / `useMutation` mit sauberer Query-Key-Factory und automatischer Invalidierung) umstellen; N+1-Abfragen (z. B. `EarningsView`) über Batch-/Aggregate-Endpunkte ablösen.
   * **`StockChart.js` (1.251 Z.) entschlacken:** Gemeinsame Chart-Overlays (`SMA`, `Bollinger`, `VWAP`, `Ichimoku`, `VolumeProfile`) in eine gemeinsame `<PriceChartOverlays />`-Komponente auslagern, um die Line/Candlestick-Duplikation zu eliminieren; Chart-State in einen Reducer oder Settings-Hook verlagern; `Ref`-Sync-Workaround durch abgeleitete Daten (`useMemo`) ersetzen.
   * **`StockTable.js` (1.549 Z.), `StockDetailPage.js` (1.069 Z.) & `CalculatedMetricsTab.js` (1.121 Z.) zerschneiden:** Bereits existierende Bausteine (`useStockSelection`, `useStockSorting`, `ActionMenu`, `TransferModal`, `DeleteConfirmationModal`) konsequent einbinden; Detail-Tabs in eigenständige Komponenten mit eigenen Queries zerlegen.
   * **Routing & globale UI vereinheitlichen:** `react-router-dom` für echte URLs/History einführen; zentralen Toast-/Confirm-Dialog-Context bauen und `window.alert`/`window.confirm` vollständig entfernen; auf **eine** Styling-Strategie (z. B. CSS Modules + globale Design-Tokens oder Tailwind) konsolidieren.

4. **Priorität 4 – Toolchain & Qualitätssicherung auf State-of-the-Art heben**
   * Migration von CRA 5 auf **Vite** (entfernt `ajv`/`--legacy-peer-deps`-Workarounds und beschleunigt Builds massiv).
   * Schrittweise Einführung von **TypeScript** (zunächst für gemeinsame API-DTOs, Services und neue Komponenten via `allowJs: true`).
   * Aufbau von **Unit-Tests für `server/indicators.js`** sowie API-Integrationstests für kritische Endpunkte (Screener, Portfolio, Alerts, Investment-Check).
