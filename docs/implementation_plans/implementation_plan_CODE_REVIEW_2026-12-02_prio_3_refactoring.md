# Priorität 3 – Frontend-Architektur & Wartbare Modularisierung

Dieses Vorhaben modernisiert die Frontend-Architektur schrittweise in vier aufeinander abgestimmten Phasen: beginnend bei der Entschlackung und Neuausrichtung der Kurs-Chart-Architektur über die Aufteilung von Detailseite und Kennzahlen-Tab bis hin zu deklarativem Datenabruf, globalem UI-Kontext, URL-Routing via HashRouter und gezielter CSS-Modules-Konsolidierung. Alle Änderungen bleiben vollständig kompatibel zum bestehenden FastAPI- und PostgreSQL-Backend, sodass keine serverseitigen Anpassungen nötig sind.

## User Review & Critical Decisions

> [!IMPORTANT] Die folgenden im Dialog bestätigten Architekturentscheidungen legen Umfang, Datenfluss, Routing und Styling verbindlich fest.

* **Gesamtumfang (bestätigt):** Alle Bausteine von Priorität 3 werden in vier geordneten Phasen geplant und umgesetzt, beginnend mit dem Kurs-Chart.
* **Chart-Architektur (bestätigt):** Sämtliche Chart-Einstellungen und Toggles wandern in einen zentralen Reducer; Datenabruf und Indikator-/Event-Anreicherung laufen unidirektional über reine abgeleitete Selektoren statt über `useRef`-Rück-Synchronisation.
* **Globale UI-Dienste & Routing (bestätigt):** Ein zentraler UI-Kontext übernimmt Toasts und Bestätigungs-Dialoge ohne Prop-Drilling; alle Abfragen werden auf deklarative React-Query-Hooks umgestellt; echte Browser-URLs und Verlauf entstehen über `HashRouter` ohne Anpassung am FastAPI-Backend.
* **Styling-Strategie (bestätigt):** Bestehende globale Design-Tokens bleiben die gemeinsame Basis; ausschließlich die im Zuge von Priorität 3 umgebauten Module werden konsequent auf CSS Modules und Design-Tokens umgestellt.

---

## 1. Overview & Core Concept

* **Was wird erreicht:**
  * Die größte und komplexeste UI-Komponente (Kurs-Chart) schrumpft durch Eliminierung doppelter Chart-Konfigurationen und Auslagerung von State und Overlay-Schichten zu einem übersichtlichen, streng getrennten Orchestrator.
  * Detailansicht und Kennzahlen-Auswertung zerfallen in kleine, spezialisierte Fachsektionen unterhalb von rund 350–450 Zeilen pro Modul.
  * Datenladevorgänge nutzen einheitlich die Stärken von React Query (Caching, Deduplizierung, automatischer Abbruch, deklarative Lade-/Fehlerzustände) statt manueller Effekt-Ketten.
  * Nutzerinnen und Nutzer erhalten echte Browser-Navigation (Zurück/Vor, Lesezeichen, F5-Reload auf Aktien- und Index-Seiten) per Hash-URLs sowie ein einheitliches Benachrichtigungs- und Dialogverhalten.
* **Zielgruppe:** Anlegerinnen und Anleger (stabilere, flackerfreie Chart-Interaktionen, schnelleres Tab-Wechseln durch echtes Query-Caching, verlässlicher Browser-Verlauf) sowie Entwicklerinnen und Entwickler (klare Modul-Grenzen, wiederverwendbare Overlay- und Query-Bausteine, keine konkurrierenden State- und Fetch-Muster).
* **Kernnutzen:** Beseitigung struktureller Wartungsbremsen und State-Synchronisationsrisiken ohne Risiko eines „Big-Bang-Rewrites“ und bei voller Kompatibilität zur produktiven FastAPI-API.

---

## 2. User Experience & Visual Design

* **Zentrale Nutzerflüsse:**
  * *Interaktive Chart-Analyse:* Beim Öffnen einer Aktie lädt der Preis-Chart mit Skelett-Platzhalter; Umschalten zwischen Linien- und Kerzen-Darstellung, Prozent-Ansicht, Log-Skala sowie Zuschalten von Overlays (SMA, Bollinger, VWAP, Ichimoku, Fibonacci, Support/Resistance, Volume Profile, Ereignisse) erfolgen ohne Sprünge oder doppelte Ladevorgänge.
  * *Aktiendetail & Kennzahlen-Navigation:* Innerhalb der Aktienseite wechseln Nutzerinnen und Nutzer nahtlos zwischen Chart, Fundamental-Kennzahlen, Analysten, Saisonalität, Zeitreihen, Branchenvergleich und Marktkontext; aktive Ansicht und gewählte Aktie bleiben in der URL (`#/stocks/...`) verankert.
  * *Earnings-Kalender & Benachrichtigungen:* Der Kalender lädt Termine progressiv ohne spürbares Blockieren; Rückmeldungen nach Aktionen (Alarm erstellt, Watchlist geändert, Fehler) erscheinen einheitlich am selben Ort über den globalen Toast-Dienst.
* **Visuelle Identität & Styling-Tokens:**
  * *Design-System-Kontinuität:* Weiterverwendung der bestehenden hellen Analyse-Oberfläche und Marken-Tokens (`--brand-primary`, `--brand-surface`, `--text-main`, `--text-muted`, `--border-color`, `--shadow-sm`).
  * *Layout-Dichte & Zahlen-Disziplin:* Kompakte, einlinige Steuerelemente in der Chart- und Tab-Toolbar, maximal eine Karten-Ebene ohne verschachtelte „Karten-in-Karten“-Boxen, tabellarische Ziffern (`tabular-nums`) für Kurse, Kennzahlen, Achsenwerte und Zeitstempel sowie ungerahmte Metadaten mit Typo-Trennern (`·`).
  * *Modularisiertes CSS:* Innerhalb der Prio-3-Module ersetzen bereichsbezogene CSS-Module die gemischten Inline-Styles und losen Legacy-Stylesheets.
* **Interaktives Feedback & Zustände:**
  * Jede Datenansicht unterscheidet klar zwischen Skelett-Ladezustand, leerem Datenzustand mit klarem Hinweis, abfangbarem Fehlerzustand mit „Erneut versuchen“-Aktion und geladenem Zustand; Statusfarben (`--success-color`, `--warning-color`, `--danger-color`) werden stets von Text oder Symbol begleitet.

---

## 3. Key Product Decisions & Trade-Offs

* **Entscheidung 1: Unidirektionaler Chart-Datenfluss + Reducer statt State-Mutationen über Refs**
  * *Gewählter Ansatz:* Chart-Einstellungen und Panel-Toggles werden in einem zentralen Reducer verwaltet; Basis-Kursdaten, bedingt nachgeladene Indikatoren und Ereignisse werden über separate React-Query-Hooks abgerufen und in einem reinen Memo-Schritt (`useMemo`) zur finalen Chart-Serie zusammengeführt.
  * *Warum:* Eliminiert die bisherige Rück-Synchronisation über mehrere `useRef`-Wächter, verhindert Endlosschleifen-Risiken, beseitigt doppelte Perioden-Mappings und macht Chart-Transformationen isoliert unit-testbar.
  * *Verworfene Alternative:* Nur UI-Elemente aus dem bestehenden Chart zu extrahieren hätte das schwer wartbare State-Synchronisationsmuster zwischen Komponente und Hooks konserviert.

* **Entscheidung 2: Gemeinsame Chart-Komposition für Linien- und Kerzendarstellung**
  * *Gewählter Ansatz:* Beide Chart-Typen teilen sich einen gemeinsamen Chart-Rahmen inklusive Achsen, Tooltip, Basis-Referenzlinie und Overlay-Schicht; lediglich die primäre Preis-Serie (Flächenlinie vs. Kerzenbalken) sowie die Prozent-Skalierung schalten je nach Modus um.
  * *Warum:* Halbiert den Rendering-Code des Hauptcharts und stellt sicher, dass neue Indikatoren oder Referenzlinien nicht mehr doppelt gepflegt werden müssen (z. B. fehlte Ichimoku bisher im Kerzenchart).
  * *Verworfene Alternative:* Zwei getrennte `<ComposedChart>`-Bäume beizubehalten hätte dauerhaft Drift zwischen Linien- und Kerzenansicht verursacht.

* **Entscheidung 3: `HashRouter` statt `BrowserRouter` oder reinem State-Routing**
  * *Gewählter Ansatz:* Einführung von `react-router-dom` mit `HashRouter` als oberster Navigationsschicht sowie Verknüpfung mit den globalen Benutzereinstellungen (`default_page`).
  * *Warum:* Ermöglicht Deep-Links, Browser-Zurück/Vor und F5-Reloads, ohne dass am produktiven FastAPI-Backend Catch-All-Routen für Frontend-Pfade ergänzt werden müssen.
  * *Verworfene Alternative:* `BrowserRouter` hätte auf dem FastAPI-Server zusätzliche SPA-Fallback-Routen erfordert; Beibehalten von reinem React-State hätte das fehlende Browser-Navigationsproblem ungelöst gelassen.

* **Entscheidung 4: Deklarative React-Query-Schicht unter Beibehaltung der bestehenden FastAPI-Endpunkte**
  * *Gewählter Ansatz:* Alle noch manuell über `useEffect` und `fetch()`/`fetchQuery` gesteuerten Views erhalten deklarative `useQuery`/`useMutation`-Hooks mit zentraler Query-Key-Factory und automatischer Invalidierung; N+1-Stellen (wie der Earnings-Kalender) steuern parallele Abfragen kontrolliert über Query-Hooks.
  * *Warum:* Nutzt Caching, Request-Deduplizierung und Mount/Unmount-Sicherheit voll aus, ohne Änderungen am bestehenden Backend vorauszusetzen.
  * *Verworfene Alternative:* Neue Backend-Batch-Endpunkte wären zwar noch kompakter, sind aber wegen des separat gepflegten FastAPI-Backends nicht Voraussetzung für Prio 3.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architektur- & Umsetzungsphasen

```
┌───────────────────────────────────────────────────────────────────────────┐
│                   App-Shell: UIContext + HashRouter                       │
│   • Globaler Toast- & Confirm-Dialog-Provider (kein Prop-Drilling)        │
│   • Zentrale Query-Key-Factory & React-Query-Provider                     │
│   • Hash-Routen (#/watchlist, #/stocks/:id, #/portfolio, #/indices, ...)  │
└───────────────┬───────────────────────────────────────────┬───────────────┘
                │                                           │
┌───────────────▼───────────────────────┐   ┌───────────────▼───────────────┐
│ Phase A: StockChart (Startpunkt)      │   │ Phase B: Detail- & Tab-Module │
│                                       │   │                               │
│  [ChartStateReducer]                  │   │  [StockDetailPage Shell]      │
│   └─ Period, Typ, Skala, Toggles      │   │   ├─ DetailHeader & Alerts    │
│                                       │   │   ├─ MarketContextTab         │
│  [useChartData] (Basis, Metriken, Div)│   │   └─ CompanyInfoTab           │
│  [useChartIndicators] (Lazy per Query)│   │                               │
│  [useChartEvents] (Debounced Query)   │   │  [CalculatedMetricsTab Shell] │
│         │                             │   │   ├─ BasicIndicatorsSection   │
│         ▼ (reines useMemo-Merge)      │   │   ├─ ValuationScoresSection   │
│  [UnifiedPriceChart + Overlays]       │   │   └─ RiskAndVwapSection       │
│   ├─ LineSeries / CandlestickSeries   │   │                               │
│   ├─ IndicatorTogglesPanel (aktiv)    │   │ Phase C & D: Querschnitt      │
│   └─ Subcharts (Volume, RSI, MACD,ATR)│   │  • Declarative Query-Hooks    │
└───────────────────────────────────────┘   │  • CSS Modules + Tokens       │
                                            └───────────────────────────────┘
```

### Datenmodell & Zustand

* **Chart-Zustand (`useReducer`):** Trennt persistierte Anzeigeeinstellungen (`isLogScale`, `isPercentageView` inkl. sauberer Snapshot-Wiederherstellung beim Wechsel in/aus der Prozent- bzw. Kerzenansicht), Zeitraum-Konfiguration, aktive Indikatoren/Ereignisse sowie geöffnete Analyse-Panels in einem einheitlichen Action-Modell.
* **Unidirektionale Chart-Daten-Pipeline:**
  * *Stufe 1 (Basisdaten):* React-Query-Abfrage des Hauptcharts, der initialen SMAs sowie abgeleiteter Analysewerte (Crossovers, Fibonacci, Support/Resistance, Divergenzen) parallel nach Zeitraum-Schlüssel.
  * *Stufe 2 (Bedingte Indikatoren & Events):* Aktivierte Indikatoren (RSI, MACD, Bollinger, ATR, VWAP, Ichimoku, Stochastic) und Event-Kategorien werden über eigene Query-Keys (`enabled` je Toggle) geladen und gecacht.
  * *Stufe 3 (Abgeleitete Projektion):* Eine reine Memo-Funktion kombiniert Basis-Serie, geladene Indikatoren, Events und Prozent-Indexierung zu genau einem unveränderlichen `displaySeries`-Array plus Achsen-Domain und `xAxisTicks`.
* **Zentrale Query-Key-Schicht:** Einheitliche Key-Struktur pro Fachdomäne (`stocks`, `watchlists`, `chart`, `indicators`, `metrics`, `alerts`, `portfolio`, `earnings`, `indices`) sorgt für konsistente Invalidierung nach Mutationen ohne doppelte manuelle State-Flags.
* **Globaler UI-Kontext & Routing-Zustand:** Toast-Warteschlange und Bestätigungsdialog leben einmalig auf App-Ebene; die gewählte Watchlist, die geöffnete Aktie bzw. der aktive Detail-Tab werden über Hash-Routen und URL-Suchparameter synchronisiert.

### Interaktions- & Phasen-Fahrplan

1. **Phase A – `StockChart` komplett neu strukturieren (erster Umsetzungsschritt):**
   * Chart-Reducer und zentrale Perioden-Konfiguration einführen; `useRef`-Synchronisation und manuelle State-Mutationen in den Chart-Hooks durch React-Query-Abfragen und reines `useMemo`-Merging ablösen.
   * Doppelten Hauptchart zu einer gemeinsamen Komposition mit austauschbarer Preis-Serie und gemeinsamer Overlay-Komponente zusammenführen; bestehendes `IndicatorTogglesPanel` einbinden und verbleibende `StockChart.css`-Regeln in CSS Modules überführen.
2. **Phase B – Detailseite & Kennzahlen-Tab modularisieren:**
   * Aktiendetailseite in Kopfzeile (inkl. täglicher Kursänderung via Query), Alarm-Popover, Marktkontext/Benchmark-Tab und Stammdaten-Tab aufteilen.
   * Kennzahlen-Tab von manuellen `AbortController`/`useState`-Ketten auf kombinierte React-Query-Hooks umstellen und in eigenständige Bewertungs-, Risiko- und VWAP-Sektionen zerlegen.
3. **Phase C – Datenabruf app-weit vereinheitlichen & N+1 bereinigen:**
   * Verbleibende Views mit manuellem `fetch()`/`useEffect` (Earnings-Kalender, Admin, Portfolio, Screener, Sektor-Vergleich, Analysten, Saisonalität, Zeitreihen) auf deklarative `useQuery`/`useMutation`-Hooks mit zentraler Fehler- und Cache-Strategie umstellen; Earnings-Nachladungen gebündelt/kontrolliert steuern.
4. **Phase D – UI-Kontext, `HashRouter` & CSS-Modules-Abschluss:**
   * Doppelten Toast-Code und `onShowToast`-Prop-Ketten durch globalen `UIProvider` ablösen; Navigation auf `HashRouter` umstellen (inkl. Übergabe an `AppHeader`/`TopNavigation` und Startseiten-Einstellung `default_page`); Inline-Styles in den umgebauten Modulen gegen CSS Modules und `variables.css`-Tokens tauschen.
