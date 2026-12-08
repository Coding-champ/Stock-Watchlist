# Priorität 4 – Frontend-Toolchain, Vitest-Tests & React Query v5

Dieses Vorhaben hebt Build-Pipeline, Test-Infrastruktur und Server-State-Bibliothek des Frontends auf einen modernen Stand: Create React App wird durch Vite ersetzt, Jest weicht Vitest inklusive neuer Flow-Integrationstests, und React Query wird von v4 auf v5 aktualisiert. Der Ausgabeordner bleibt unverändert `build`, TypeScript wird vereinbarungsgemäß zunächst zurückgestellt, und das bestehende FastAPI-Backend bleibt unberührt.

## User Review & Critical Decisions

> [!IMPORTANT] Die folgenden im Dialog bestätigten Entscheidungen steuern Umfang, Build-Ausgabe, Sprachwahl und Test-Modernisierung verbindlich.

* **Gesamtumfang (bestätigt):** Umsetzung der **Vite- und Vitest-Migration** sowie des **Upgrades auf React Query v5**.
* **Build-Ausgabeordner (bestätigt):** Vite erzeugt den Produktions-Build weiterhin in **`build`**, sodass dein produktives FastAPI-Backend und die lokale Auslieferung ohne Pfadanpassung weiterlaufen.
* **TypeScript (bestätigt):** Eine Einführung von TypeScript wird **zunächst komplett zurückgestellt**; die Codebasis bleibt in modernem JavaScript.
* **Tests & React Query (bestätigt):** Umstellung auf **Vitest**, Reparatur des fehlerhaften Kennzahlen-Label-Tests, Aufbau **kritischer Flow-Integrationstests** sowie vollständiges Upgrade auf **React Query v5**.

---

## 1. Overview & Core Concept

* **Was wird erreicht:**
  * Die seit Jahren nicht mehr gepflegte Create-React-App-Toolchain samt Node-22-/React-19-Workarounds (`--legacy-peer-deps`, gepinnte transitive Pakete) verschwindet vollständig zugunsten von Vite mit Sekunden-schnellen Kaltstarts und Produktions-Builds.
  * Die Test-Pipeline läuft unter Vitest im selben Modul- und Bundler-Kontext wie der Produktions-Build, prüft neben reinen Hilfsfunktionen auch zentrale Nutzerflüsse End-to-End im DOM und liefert eine grüne Gesamt-Suite ohne bekannte Fehltests.
  * React Query v5 ersetzt alle veralteten v4-Signaturen (`onError`-Callbacks direkt in Queries, `keepPreviousData`-Flag, `mutation.isLoading`, Positionsargumente) durch die aktuelle, konsistente Objekt-API.
* **Zielgruppe:** Entwicklerinnen und Entwickler (schnelle Builds, saubere Abhängigkeiten ohne Install-Flags, verlässliche Regressionstests vor Releases) sowie mittelbar Anlegerinnen und Anleger durch stabile Lade-, Fehler- und Mutationszustände.
* **Kernnutzen:** Beseitigung des größten verbliebenen Wartungs- und Upgrade-Risikos im Frontend bei null Eingriffen ins FastAPI-Backend.

---

## 2. User Experience & Visual Design

* **Unveränderte Benutzeroberfläche & Flows:**
  * Für Endnutzerinnen und Endnutzer bleiben Layout, Navigation über Hash-URLs, Design-Tokens, CSS Modules, Tabellen, Charts, Screener, Portfolio, Alarme und Investitions-Check optisch und funktional vollständig identisch.
  * Während des Upgrades auf React Query v5 bleiben alle interaktiven Zustände erhalten: Skelett-/Ladeanzeigen, Toast-Meldungen über den zentralen UI-Kontext bei Abruf- oder Mutationsfehlern, deaktivierte Speicher-Buttons während laufender Mutationen sowie flackerfreie Übergänge bei Filter- und Zeitraumwechseln.
* **Konsistenzprüfung im Test:**
  * Die neuen Flow-Tests prüfen gezielt Nutzerreisen von der Lade- über die Eingabe- bis zur Erfolgs-/Fehler-Rückmeldung (u. a. Watchlist- und Aktienverwaltung, Screener-Filterung, Portfolio-Transaktionen, Alarm-Steuerung und Investitions-Check).

---

## 3. Key Product Decisions & Trade-Offs

* **Entscheidung 1: Vite mit unverändertem Ausgabeordner `build` und Proxy-Konfiguration**
  * *Gewählter Ansatz:* Vite übernimmt Dev-Server, Proxy auf das API-Ziel und Produktions-Bundling, schreibt das Build-Ergebnis aber gezielt in den gewohnten `build`-Ordner und liest bestehende API-Umgebungsvariablen weiterhin mit aus.
  * *Warum:* Keine Anpassung an bestehenden Server-Startskripten, Deployment-Pipelines oder FastAPI-Static-Mounts nötig; gleichzeitig entfallen `react-scripts` und `http-proxy-middleware`.
  * *Verworfene Alternative:* Standard-Ordner `dist` hätte Anpassungen im Server-Serving und in Produktions-Skripten erzwungen.

* **Entscheidung 2: JSX-Unterstützung in bestehenden `.js`-Modulen statt Massenumschreibung auf `.jsx`/`.ts`**
  * *Gewählter Ansatz:* Da TypeScript zurückgestellt ist, verarbeitet die Vite-/Vitest-Konfiguration JSX in bestehenden `.js`-Komponenten sauber weiter, statt dutzende Modulendungen pauschal umzubenennen.
  * *Warum:* Hält die Änderungen fokussiert, schützt Import-Pfade in bestehenden Modulen und hält den Diff für ein späteres optionales TypeScript-Vorhaben sauber.
  * *Verworfene Alternative:* Pauschales Umbenennen aller Dateien vorab würde unnötiges Diff-Rauschen ohne fachlichen Mehrwert erzeugen.

* **Entscheidung 3: Geordnete Umstellung auf React Query v5 in einem dedizierten Migrationsschritt**
  * *Gewählter Ansatz:* Alle Query- und Mutationsaufrufe werden auf die einheitliche v5-Objektsyntax umgestellt; Fehler-Toasts von Queries wandern in zentrale Cache- bzw. Effekt-Handler, `keepPreviousData` nutzt die neue `placeholderData`-Funktion, Mutationen prüfen `isPending`, und Infinite-Queries erhalten einen expliziten Start-Page-Parameter.
  * *Warum:* React Query v5 entfernt v4-Kompatibilitätsbrücken konsequent; eine saubere, vollständige Anpassung verhindert stille Laufzeitfehler wie ausbleibende Toasts oder kaputte Button-Sperren.
  * *Verworfene Alternative:* Ein Verbleib auf v4 hätte den alten Major-Stand eingefroren und Kompatibilitätswarnungen mit neueren Devtools/React-Versionen verlängert.

* **Entscheidung 4: Vitest + Fetch-Mocking im Komponentenverbund für kritische Flows**
  * *Gewählter Ansatz:* Bestehende Unit-Tests werden auf die Vitest-API portiert (inkl. Reparatur des veralteten Kennzahlen-Label-Tests), ergänzt um deterministische Flow-Integrationstests für die zentralen App-Bereiche über kontrolliertes API-Mocking.
  * *Warum:* Vitest teilt sich Konfiguration und Resolver direkt mit Vite; schnelle, isolierte Flow-Tests decken reale Nutzerketten inklusive React-Query-Invalidierung und UI-Dialogen ab, ohne laufendes Backend zu benötigen.
  * *Verworfene Alternative:* Jest neben Vite weiterzuführen würde doppelte Transform-Konfigurationen (Babel + Vite) erfordern.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Ziel-Architektur von Build, Runtime & Tests

```
┌───────────────────────────────────────────────────────────────────────────┐
│                         Build & Dev Toolchain (Vite)                      │
│  • HTML-Einstieg auf Frontend-Root-Ebene (Modul-Einstieg statt CRA)     │
│  • API-Proxy (/api -> FastAPI-Ziel) + envPrefix-Kompatibilität            │
│  • Produktions-Ausgabe weiterhin in build/ (nahtlos für FastAPI & Server) │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │
        ┌───────────────────────┴───────────────────────┐
        ▼                                               ▼
┌───────────────────────────────────────┐   ┌───────────────────────────────┐
│   Runtime: React 19 + React Query v5  │   │  Test-Runner: Vitest (jsdom)  │
│                                       │   │                               │
│  • QueryClient mit zentralem          │   │  • Gemeinsame Vite-Auflösung  │
│    QueryCache-Error-Handling          │   │  • Globales Test-Setup        │
│  • Einheitliche Objekt-Signaturen     │   │    (jest-dom, Polyfills)      │
│  • placeholderData(keepPreviousData)  │   │  • Portierte Unit-Tests       │
│  • mutation.isPending statt isLoading │   │  • Reparierter Label-Test     │
│  • InfiniteQuery mit initialPageParam │   │  • Kritische Flow-Tests:      │
│  • Devtools v5 kompatibel             │   │    Watchlist, Screener,       │
│                                       │   │    Portfolio, Alerts, Check   │
└───────────────────────────────────────┘   └───────────────────────────────┘
```

### Migrations- & Prüfungsfahrplan in drei geordneten Schritten

1. **Schritt 1 – Vite-Migration & Proxy-Ablösung:**
   * Entfernen von Create React App und Legacy-Proxy-Abhängigkeiten; Einführung von Vite inklusive React-Plugin und sauberem JSX-Handling für bestehende JavaScript-Module.
   * Verlagerung des HTML-Templates an die von Vite erwartete Root-Position des Frontends ohne CRA-Platzhalter, Anpassung der Umgebungsvariablen-Auswertung und Konfiguration des Ausgabeordners `build` sowie des lokalen `/api`-Proxys.
   * Bereinigung der Paketabhängigkeiten, sodass Installation und Produktions-Build sauber ohne `--legacy-peer-deps`-Zwang laufen.
2. **Schritt 2 – Upgrade auf React Query v5:**
   * Aktualisierung von Kernbibliothek und Devtools auf v5.
   * Einheitliche Umstellung aller Hooks, Views und des zentralen Query-Wrappers auf v5-Objektsignaturen (`queryKey`, `queryFn`, `mutationFn`, `invalidateQueries({ queryKey })`), Überführung von `onError`-Query-Callbacks auf v5-kompatible Cache-/Effekt-Muster, Umstellung von `keepPreviousData`, `mutation.isPending` sowie `initialPageParam` in paginierten Abfragen.
   * Sicherstellen, dass alle Lade-, Disabled-, Cache-Invalidierungs- und Toast-Verhalten exakt erhalten bleiben.
3. **Schritt 3 – Vitest-Umstellung & kritische Flow-Tests:**
   * Einführung von Vitest mit `jsdom`-Umgebung, Polyfills (`ResizeObserver`, `matchMedia`) und `jest-dom`-Matchern.
   * Portierung aller bestehenden Test-Suiten auf Vitest und Angleichung des veralteten Kennzahlen-Label-Tests an die fachlich bereits korrekte deutsche Übersetzung.
   * Ergänzung robuster Flow-Integrationstests für zentrale Nutzerflüsse (Watchlist/Aktienverwaltung, Screener-Filterung & Ergebnisse, Portfolio-Transaktionen, Alert-Workflow sowie Investitions-Check-Stepper) mit vollständigem Nachweis über Build, Lint und Live-Endpunkte.
