# Code-Review-Restarbeiten: API-Härtung, Betriebsstabilität & Wartbarkeit

Dieser Plan bündelt die nach den Prio-1-bis-4-Refactorings noch offenen, direkt umsetzbaren Befunde aus dem [Code-Review vom 02.12.2026](../code_reviews/CODE_REVIEW_2026-12-02_Gemini_Hydrogen.md), dem [Maintenance-Review](../code_reviews/CODE_REVIEW_Maintainance_Best_Practises_devin.md) und dem [Security-Maintenance-Review](../code_reviews/CODE_REVIEW_Security_Maintenance_devin.md). Abgeschlossene Arbeiten wie Route-/Service-Modularisierung, CORS-Wildcard-Entfernung, Vite, Vitest und React Query v5 werden nicht erneut eingeplant. Die Alembic-Infrastruktur (`alembic.ini`, `alembic/env.py`) existiert, es fehlt jedoch eine Baseline-Revision unter `alembic/versions/`; das wird in diesem Plan nachgezogen.

## User Review & Critical Decisions

> [!IMPORTANT] Die folgenden Punkte legen den vorgeschlagenen Umfang fest. Produkt- und Skalierungsentscheidungen, die über ein allgemeines Rest-Refactoring hinausgehen, bleiben im [Feature-Backlog](../feature_backlog.md).

* **Authentifizierung und Benutzertrennung:** Nicht Bestandteil dieses Plans. Die erforderliche Entscheidung „lokaler Einzelplatz oder Mehrbenutzerbetrieb“ sowie Authentifizierung und Datenbesitz sind als eigenständiges Vorhaben im Backlog erfasst. Bis dahin darf die Anwendung nicht in einem nicht vertrauenswürdigen Netzwerk exponiert werden.
* **Rückwärtskompatibilität:** Bestehende API-Pfade und Antwortformate bleiben erhalten. Überlappende `/stock-data`-Routen werden nicht unangekündigt gelöscht; sie werden inventarisiert und nur nach Migration der Aufrufer als Legacy markiert.
* **Eingabelimits:** Vorgeschlagene Startwerte sind maximal 100 Einträge pro Bulk-Anfrage und 1 MiB pro CSV-Upload. Grenzwerte sollen zentral konfigurierbar sein; endgültige Werte sind mit den tatsächlichen UI- und Import-Anwendungsfällen abzugleichen.
* **Cache und Scheduler:** Der unmittelbare Umfang bleibt für einen einzelnen App-Prozess ausgelegt. Redis und ein verteilter Cache sind ausdrücklich ausgenommen. Der Scheduler darf nicht unkontrolliert je Web-Worker vervielfacht werden.
* **Validierung:** Lokale API-Tests benötigen eine PostgreSQL-Testdatenbank. „Grün“ gilt erst nach dem CI-Lauf mit dem Test-Postgres-Service und nicht allein nach Unit-Tests.

---

## 1. Overview & Core Concept

* **Was wird erreicht:**
  * Riskante Eingaben und Ressourcenverbrauch werden begrenzt (Bulk-Listen, CSV, Query-Limits und externe Refresh-Aufrufe).
  * Fehlerantworten enthalten keine internen SQL-, DB-, Provider- oder Dateipfad-Details; Details bleiben in Logs mit Request-ID nachvollziehbar.
  * Cache- und Scheduler-Verhalten ist für den dokumentierten Single-Process-Betrieb begrenzt und vorhersehbar.
  * Die Backend-Teststruktur wird mit `pytest.ini`, CI und tatsächlichen Testverzeichnissen in Einklang gebracht; relevante Tests und Abhängigkeiten werden nicht stillschweigend ausgelassen.
  * Schema-Änderungen laufen über eine Alembic-Baseline und nachfolgende Revisionen statt über Import-`create_all` oder lose Skripte unter `backend/app/migrations/`.
  * Überlappende API-Pfade und schwach typisierte Responses werden dokumentiert und schrittweise stabilisiert, ohne bestehende Clients zu brechen.
  * Die verbleibenden großen bzw. gemischten Datenmodule werden dort weiter zerlegt, wo dies die Provider- und Datenfluss-Grenzen verbessert.
* **Kernnutzen:** Schließt konkrete Sicherheits- und Zuverlässigkeitslücken, ohne Authentifizierung, Multi-Tenancy, Redis oder eine API-Versionierung in ein unangemessen großes Refactoring hineinzuziehen.

---

## 2. Scope & Quality Standards

### Im Umfang

1. Produktionskonfiguration und sichere API-Fehlerantworten.
2. Eingabe- und Größenlimits für Bulk-, CSV-, Query- und Refresh-Pfade.
3. Konsistente, angemessen begrenzte Rate-Limits für ressourcenintensive Endpunkte.
4. Produktionsgeeignete Security-Header-/Docs-Konfiguration und getrennte Dev-/Prod-Startanweisungen.
5. Testpfade, Testabhängigkeiten und Backend-CI-Abdeckung.
6. Begrenzter und gezielt invalidierbarer In-Memory-Cache sowie eindeutige Scheduler-Ownership.
7. Typisierte API-Responses, Legacy-Endpunkt-Inventar und konkrete Earnings-Request-Optimierung.
8. Weitere Modularisierung der verbliebenen großen yfinance-/Schema-Module, unter Beibehaltung der öffentlichen Importpfade.
9. Frontend-Code-Splitting für große, nicht initial benötigte Bereiche.
10. Alembic-Baseline-Revision und dokumentierter Migrationspfad für alle weiteren Schema-Änderungen.

### Nicht im Umfang

- Authentifizierung, Rollenmodell und Benutzer-/Mandantentrennung.
- Redis, verteiltes Rate-Limiting, horizontaler Multi-Worker-Betrieb als Ganzes.
- Vollständige SQLAlchemy-2.0-/Pydantic-/Datetime-Migration; die Deprecations bleiben im Backlog.
- TypeScript, vollständige CSS-Neuordnung, i18n und API-Versionierung.
- Weitere Zerlegung verbliebener Frontend-Monolithen (`StocksSection`, `SeasonalityTab`, `App.js`, `App.css`), Umordnung der flachen Komponentenstruktur und Vereinheitlichung verbliebener Fetch-Muster (`useApi`/`fetchQuery`).
- Crypto-Provider/Asset-UI, Docker/Compose und ein umfassendes DB-Performance-Audit.
- Pauschaler Ersatz aller yfinance-`.info`-Zugriffe ohne Feld- und Laufzeitmessung.

### Abnahmekriterien

- Ungültige bzw. übergroße Requests werden kontrolliert mit `4xx` abgewiesen, bevor vollständige Dateien oder unbeschränkte Arbeit verarbeitet werden.
- Unbehandelte Fehler liefern generische Client-Payloads mit `request_id`; interne Details werden geloggt, aber nicht an Clients zurückgegeben.
- Rate-Limits sind für Bulk-, Refresh-, Import- und weitere externe Datenabrufe abgedeckt und dokumentiert. Die Prozesslokalität wird ausdrücklich als Single-Process-Beschränkung kenntlich gemacht.
- Cachegröße, Ablauf und gezielte Invalidierung haben fokussierte Tests.
- Der Scheduler wird pro vorgesehenem Prozess genau einmal initialisiert; Web-Worker starten nicht versehentlich duplizierte Scheduler.
- Der Standard-CI-Testlauf sammelt die vorgesehenen Unit- und API-Tests. Der PostgreSQL-Service wird benötigt und verwendet ausschließlich eine Testdatenbank.
- `alembic/versions/` enthält eine Baseline, die zum aktuellen `Base.metadata` passt; `alembic check` bzw. `alembic history` laufen gegen die Testdatenbank ohne Drift zum Modellstand.
- Vorhandene Frontend-API-Flows bleiben kompatibel; Änderungen an API-Antworten sind durch Vertrags-/Routertests abgedeckt.
- Frontend-Tests, Lint und Produktions-Build sind erfolgreich; der Build weist keine ungewollte Regression bei initial geladenem Code auf.

---

## 3. Key Product Decisions & Trade-Offs

* **Entscheidung 1: Fail-closed Produktionskonfiguration ohne unnötigen lokalen Bruch**
  * *Vorgeschlagener Ansatz:* `DATABASE_URL` muss in `ENVIRONMENT=production` explizit gesetzt sein und darf nicht auf `postgres:postgres` zurückfallen. Für lokale Entwicklung und Tests bleiben dokumentierte Beispielwerte möglich; Secrets gehören nicht in `.env.example`.
  * *Warum:* Verhindert stillen Betrieb mit bekanntem Passwort, ohne lokale Einrichtung unnötig zu erschweren.

* **Entscheidung 2: Zentrale Fehlerantworten statt rohe `str(exc)`-Details**
  * *Vorgeschlagener Ansatz:* Erwartete Domain-/Validierungsfehler erhalten kontrollierte Statuscodes und Meldungen. Unerwartete Fehler werden einmal zentral mit Stacktrace und Request-ID geloggt und mit generischer Antwort zurückgegeben. Bestehende Handler, die `HTTPException(500, detail=str(exc))` erzeugen, werden angepasst.
  * *Warum:* Ein globaler Handler schützt nicht vor explizit aus Routen ausgelieferten Exception-Texten.

* **Entscheidung 3: Grenzen vor zusätzlicher Infrastruktur**
  * *Vorgeschlagener Ansatz:* Für den dokumentierten Single-Process-Betrieb werden Eingabelimits, ein begrenzter Cache und In-Memory-Rate-Limits verwendet. Eine verteilte Infrastruktur wird nur im separaten Skalierungsvorhaben ergänzt.
  * *Warum:* Die unmittelbar beobachteten Speicher- und Last-Risiken lassen sich adressieren, ohne Redis als Betriebsabhängigkeit einzuführen.

* **Entscheidung 4: API-Pfade stabil halten, Ambiguität aber abbauen**
  * *Vorgeschlagener Ansatz:* `/stocks/...` und `/stock-data/...` werden auf doppelte Ressourcenoperationen geprüft. Der aktuell genutzte Frontend-Pfad gilt als primär; kompatible Zweitpfade werden dokumentiert und gegebenenfalls als deprecated markiert, nicht sofort entfernt.
  * *Warum:* Verhindert, dass eine Refactoring-Bereinigung bestehende Clients bricht.

* **Entscheidung 5: Alembic-Baseline nachziehen, historische Skripte nicht als Quelle der Wahrheit belassen**
  * *Vorgeschlagener Ansatz:* Eine initiale Revision unter `alembic/versions/` aus dem aktuellen SQLAlchemy-`Base.metadata` erzeugen (stamp/baseline für bestehende Datenbanken). Neue Schema-Änderungen entstehen ausschließlich als Alembic-Revisionen. Die Skripte unter `backend/app/migrations/` gelten als historisch; sie werden nicht parallel weitergeführt und im Runbook als nicht kanonisch gekennzeichnet.
  * *Warum:* `Base.metadata.create_all()` ist aus `main.py` entfernt, ohne Baseline bleibt aber kein reproduzierbarer Migrationspfad. Lose Legacy-Skripte neben Alembic erzeugen Schema-Drift.
  * *Verworfene Alternative:* `create_all` wieder einzuschalten oder die Legacy-Skripte als inoffiziellen Migrationsweg zu belassen würde den Prio-2-Befund nur scheinbar schließen.

* **Entscheidung 6: yfinance-Optimierung messen statt blind ersetzen**
  * *Vorgeschlagener Ansatz:* `info`-Nutzung bleibt für Datenfelder, die `fast_info` nicht bereitstellt, erlaubt. Dieses Vorhaben modularisiert verbliebene Verantwortlichkeiten und reduziert Request-Wasserfälle; ein allgemeiner Austausch wird erst durch Messwerte begründet.
  * *Warum:* Die bisherigen Reviews identifizieren `.info` als langsam, aber nicht alle Verwendungen sind funktional durch `fast_info` ersetzbar.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Ziel-Datenfluss

```text
HTTP request
  -> typed validation + configured size limits
  -> router returns domain-safe errors (request_id)
  -> service / MarketDataOrchestrator
  -> bounded cache and explicitly owned scheduler work

pytest.ini -> tests/unit + tests/unit_tests (one canonical location)
           -> tests/api (PostgreSQL test service)
           -> CI executes the same declared suite and required lint targets

alembic/versions baseline -> Base.metadata
           -> subsequent revisions only for schema changes
           -> backend/app/migrations/ treated as historical

Earnings screen -> bounded batch request(s) -> normalized response
                -> React Query cache -> progressive UI rendering
```

### Umsetzungsphasen

1. **Phase A – Test- und CI-Verlässlichkeit**
   * Teststruktur festlegen und `tests/unit_tests` in den Standardtestlauf integrieren (direkt per `pytest.ini` oder nach Umzug in `tests/unit`).
   * Echte Unit-Tests aus dem obersten `tests/`-Verzeichnis in definierte Testordner verschieben; Debug-/manuelle Server-Skripte aus der automatischen Collection herausnehmen.
   * `psutil` als Testabhängigkeit deklarieren, falls `test_performance_metrics.py` ein automatisierter Test bleiben soll; andernfalls das Skript als manuelles Tool kennzeichnen und außerhalb der Test-Collection platzieren.
   * CI- und lokale Befehle dokumentieren. API-Tests laufen nur gegen `TEST_DATABASE_URL` und den Postgres-Service; verhindern, dass ein fehlender Testserver als erfolgreiche Suite fehlinterpretiert wird.
   * Ruff-Ziele auf dieselben aktiven Testordner ausrichten.

2. **Phase B – API-Härtung und sichere Betriebsdefaults**
   * `Settings` validiert `DATABASE_URL` im Produktionsmodus als erforderlich; `.env.example` enthält ausschließlich sichere Platzhalter und passende CORS-/Scheduler-Beispiele.
   * Konkrete Maximalwerte für Bulk-IDs, Such-/Pagination-Limits und Refresh-Parameter festlegen; Query-Parameter mit `ge`/`le`, Enums/Literals und Request-Schemas mit Maximalgrößen absichern.
   * CSV-Upload vor dem vollständigen Einlesen auf maximal 5 MiB begrenzen und Zeilen-/Eintragszahl validieren. Fehlerhafte Datei oder Größe liefert eine kontrollierte `4xx`-Antwort.
   * Bestehende Rate-Limits inventarisieren und fehlende teure Provider-, Bulk-, Import- und Refresh-Endpunkte absichern. Unbegrenzte Endpunkte erhalten mindestens einen passenden Default; Limits und Single-Process-Beschränkung dokumentieren.
   * Alle bekannten `detail=str(exc)`- und `{"error": str(exc)}`-Pfade in Routern/Services behandeln. Erwartete Fehler bleiben verständlich; unerwartete Fehler werden intern mit `logger.exception` und Request-ID geloggt.
   * CORS auf tatsächlich benötigte Origins, Methoden und Header begrenzen. `allow_credentials=False`, sofern vor Authentifizierung kein Cookie-/Credential-Fluss benötigt wird; bei Vite-Proxy und Same-Origin-Auslieferung CORS nicht unnötig öffnen.
   * Security-Header ergänzen bzw. prüfen: CSP zunächst im Report-Only-Modus testen und erst nach Frontend-/Asset-Verifikation erzwingen. `/docs`, `/redoc` und `/openapi.json` in Produktion per Konfiguration deaktivieren, falls kein öffentlicher API-Vertrag benötigt wird.
   * Dev-Start mit `--reload` von einer dokumentierten Produktions-Startanweisung ohne Reload trennen. Lokale Bindung bleibt Standard; externe Exposition setzt TLS/Reverse-Proxy und die separat geplante Authentifizierung voraus.
   * Alembic-Baseline anlegen (`alembic/versions/`, passend zu allen aktuellen Modellen). Bestehende Datenbanken per Stamp auf die Baseline setzen, ohne die Tabellen neu zu erzeugen. Zusammenspiel mit den historischen Skripten unter `backend/app/migrations/` dokumentieren; künftige Modelländerungen nur noch als Alembic-Revision. `alembic check` / `alembic history` gegen die Testdatenbank verifizieren.

3. **Phase C – Cache- und Scheduler-Lebenszyklus**
   * `SimpleCache` erhält eine definierte Maximalgröße, deterministisches Entfernen abgelaufener Einträge und threadsicheren Zugriff für den Single-Process-Betrieb.
   * `invalidate_chart_cache(ticker)` entfernt tatsächlich alle passenden Cache-Keys; Tests decken Ablauf, Kapazitätsgrenze und ticker-spezifische Invalidierung ab.
   * Scheduler-Initialisierung wird an einen klaren Lifespan-/Worker-Lifecycle gebunden. Scheduler-Ausführung wird durch eine explizite Worker-Rolle oder einen separaten Prozess auf genau einen Owner begrenzt.
   * Ohne verteilten Lock darf ein Deployment mit mehreren Web-Workern nicht standardmäßig Scheduler-Jobs in jedem Worker starten; Konfiguration und Runbook dokumentieren den sicheren Betrieb.

4. **Phase D – API-Verträge und Datenabrufe**
   * `/stocks`- und `/stock-data`-Pfade für Historie, Fundamentals und Refresh anhand des Frontend-Verbrauchs/OpenAPI erfassen. Tests halten alle aktiven Pfade fest; nicht-kanonische Aliase bekommen Deprecation-Dokumentation und einen Migrationspfad.
   * Fehlende Pydantic-`response_model`s zuerst für `stock_data`, Indices, Screener und weitere im Review genannte Endpunkte ergänzen. Unbekannte oder optionale Werte präzise darstellen; Response-Formate gegenüber dem aktuellen Frontend testen.
   * Earnings-Requests auf eine begrenzte Batch-/Aggregate-Schnittstelle umstellen. Die Batchgröße ist begrenzt; Response enthält normalisierte Kalenderdaten und notwendige Kennzahlen. Fehler/fehlende Daten je Aktie bleiben getrennt auswertbar, statt die gesamte Antwort stillschweigend zu verwerfen.
   * `yfinance/price_data.py` in klar getrennte Lade-, Zeitraum-/Resampling-, Indikator-/Event- und Serialisierungsschritte aufteilen. Öffentliche Import-/Funktionspfade bleiben zunächst über eine Fassade kompatibel; Datenformate und Periodenverhalten werden mit Regressionstests abgesichert.
   * `models`/`schemas` nach Domäne aufteilen, wenn Importgraph und öffentliche Re-Exports getestet werden können; bestehende `backend.app.models`- und `backend.app.schemas`-Importe bleiben bis zur schrittweisen Migration kompatibel.

5. **Phase E – Frontend-Ladepfade und Initial-Bundle**
   * Große Seitenbereiche (z. B. Admin, Portfolio, Earnings, Investment-Check und Index-/Stock-Detailansichten) mit `React.lazy`/`Suspense` nur bei Routenwechsel laden.
   * Lade-, Fehler- und Fallback-Zustände bleiben zugänglich und entsprechen den bestehenden UI-Mustern.
   * Route- oder Bereichsfehler mit passenden `ErrorBoundary`-Fallbacks abfangen; vorhandene Toasts und erneute Ladeaktionen nicht durch einen globalen White-Screen ersetzen.
   * Earnings nutzt die Backend-Batchantwort statt pro Titel Client-Requests abzufeuern; Query-Keys und gezielte Invalidierung bleiben semantisch.
   * Build-Ausgabe vor/nach der Änderung vergleichen; Ziel ist eine deutlich kleinere initiale JS-Übertragung ohne Regression des Produktions-Builds.

---

## 5. Verification Plan

### Backend

```powershell
.\.venv\Scripts\python.exe -m pytest
.\.venv\Scripts\python.exe -m pytest tests\unit tests\unit_tests
ruff check backend tests\api tests\unit tests\unit_tests
```

* API-Tests müssen mit dem CI-Postgres-Service laufen; lokal `TEST_DATABASE_URL` ausdrücklich auf eine dedizierte Testdatenbank setzen.
* Ergänzende Tests: Produktionskonfiguration ohne `DATABASE_URL`, Bulk-/CSV-Grenzwerte, generische 500-Antwort mit Request-ID, Cache-Verhalten, Scheduler-Ownership, API-Response-Verträge und Alembic-Baseline (`alembic history`, `alembic check` gegen die Testdatenbank).
* Erwartung: keine unaufgelösten Setup-Fehler; alle für CI vorgesehenen Tests laufen tatsächlich, ohne Live-yfinance- oder externe Netzabhängigkeit.

### Frontend

```powershell
Set-Location frontend
npm test
npm run lint
npm run build
```

* Earnings-Integrationstest prüft Batchverhalten, partielle Fehler und progressive Anzeige.
* Lazy-Route-Tests prüfen Fallback, Navigationsziele und UI-Zustände.
* Erwartung: alle Tests, Lint und Build grün; initiale Chunkgröße wird gegenüber dem festgehaltenen Vite-Baseline-Build reduziert.

### Security / API smoke checks

* Testen, dass unerwartete Exception-Texte weder in HTTP-Payloads noch in CSV-/Upload-Fehlermeldungen an Clients gelangen.
* Prüfen, dass ein zu großer Upload vor vollständigem Einlesen abgewiesen wird.
* Prüfen, dass Security-Header und Request-ID auf Fehler- wie Erfolgsantworten gesetzt werden.
* Prüfen, dass Produktionsmodus ohne konfigurierte Datenbank-URL und mit nicht erlaubtem CORS-Origin kontrolliert fehlschlägt bzw. blockiert.

---

## 6. Backlog-Abgrenzung

Die folgenden Review-Findings werden absichtlich nicht in diesem allgemeinen Rest-Refactoring umgesetzt:

- Authentifizierung, Rollen und Mandantentrennung: [Backlog-Eintrag](../feature_backlog.md#authentifizierung-und-mandantentrennung).
- Redis, verteilte Cache-/Rate-Limit-Infrastruktur und horizontale Skalierung: [Backlog-Eintrag](../feature_backlog.md#verteiltes-caching-und-multi-prozess-betrieb).
- TypeScript, vollständige CSS-Konsolidierung, i18n, API-Versionierung und Plattform-/Repository-Arbeiten: [Backlog](../feature_backlog.md#frontend--und-plattformmodernisierung).
- Verbliebene Frontend-Monolithen, flache Komponentenstruktur und gemischte Fetch-Muster: [Backlog-Eintrag](../feature_backlog.md#frontend-modularisierung-und-datenabruf).
- Crypto-/Multi-Asset-Produktfunktion, umfassendes DB-Tuning und pauschale `.info`-Ablösung: separate Produkt-/Messvorhaben im [Backlog](../feature_backlog.md).

