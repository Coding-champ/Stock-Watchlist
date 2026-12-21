# AGENTS.md

## Projekt

FastAPI-Backend (Python 3.14) und React-Frontend (Vite, Node.js 26),
Datenbank PostgreSQL. Verwaltung von Aktien-Watchlisten mit Kursdaten,
Preis- und Kennzahlen-Alerts sowie technischen Analysen.

Weiterführende Doku (bei Bedarf lesen, nicht vorab):

- docs/architecture.md – Aufbau, Schichten, Datenfluss
- docs/api_route_inventory.md – alle API-Routen
- docs/changelog.md – Änderungshistorie

## Befehle

Backend (aus `<backend-Ordner>`, virtuelle Umgebung vorher aktivieren):

- Tests: `pytest -q`
- Einzelner Test: `pytest path/to/test_x.py::test_name -q`
- Coverage: `pytest --cov --cov-fail-under=90` (benötigt pytest-cov)
- Lint/Format: `ruff check backend tests && ruff format backend tests`
- Dependencies: `pip install -r requirements.txt` bzw. `pip install -r requirements-dev.txt` für Entwicklung

Frontend (aus `<frontend-Ordner>`):

- Dev-Server: `npm run dev`
- Build: `npm run build`
- Lint/Tests: `npm run lint` und `npm test` (aus `frontend/`)

## Arbeitsweise

- Code, Docstrings und Kommentare auf Deutsch.
- Bei trivialen Aufgaben (Tippfehler, Einzeiler) ohne Rückfrage handeln.

### Vor dem Coden

- Annahmen benennen. Bei mehreren möglichen Auslegungen diese nennen, nicht still
  eine wählen.
- Bei Unklarheit nachfragen. Gibt es einen einfacheren Weg, das sagen und begründen.

### Einfachheit

- Nur umsetzen, was verlangt ist: keine Zusatzfunktionen, keine Abstraktion für
  Einmalcode, keine ungefragte Konfigurierbarkeit.
- Fehlerbehandlung an den Systemgrenzen (API-Eingaben, Datenbank, externe Dienste),
  nicht für unmögliche interne Zustände.
- Zuerst vorhandenen Code und vorhandene Libraries wiederverwenden.
  Kein neues Pattern und keine neue Technologie, bevor der bestehende Ansatz ausgereizt ist.

### Gezielte Änderungen

- Jede geänderte Zeile muss sich auf die Aufgabe zurückführen lassen.
- Benachbarten Code, Kommentare und Formatierung nicht „verbessern“, Stil des
  Bestehenden übernehmen.
- Imports, Variablen und Funktionen entfernen, die durch die eigene Änderung
  ungenutzt wurden. Anderen toten Code erwähnen, nicht löschen.
  (Ausnahme: die Skills `refactor-module` und `review-and-test-module`.)
- Aufrufer geänderter Funktionen prüfen.

### Zielorientiert

- Aufgaben in prüfbare Ziele übersetzen:
  - Bug beheben: erst einen Test schreiben, der ihn reproduziert, dann grün machen.
  - Validierung ergänzen: Tests für ungültige Eingaben, dann implementieren.
  - Refactoring: Tests vorher und nachher grün.
- Bei mehrschrittigen Aufgaben kurz den Plan nennen, jeweils mit Prüfschritt.
- Vor Abschluss müssen Lint, Typprüfung und Tests grün sein.

## Architektur

- Route-Handler validieren und delegieren nur, Geschäftslogik liegt in der
  Service-Schicht. Details: docs/architecture.md
- Abhängigkeiten werden injiziert (FastAPI `Depends`), keine globalen Singletons.
- Schemaänderungen an der Datenbank nur über Migrationen.

## Dokumentation pflegen

- API-Route hinzugefügt, geändert oder entfernt: docs/api_route_inventory.md
  im selben Change aktualisieren.
- Strukturelle Änderung (neue Schicht, neues Modul, anderer Datenfluss):
  docs/architecture.md anpassen.
- Nutzersichtbare Änderung: Eintrag in docs/changelog.md im dort üblichen Format.
- Ändern sich Befehle oder Setup, diese Datei und die README anpassen.

## Tests

- Tests dürfen nicht abgeschwächt oder gelöscht werden, nur um sie grün zu bekommen.
- Coverage ≥ 90 % für neue oder überarbeitete Module, gemessen mit dem Befehl oben.
- Weitere Regeln: .github/instructions/tests.instructions.md

## Sicherheit

- Keine Secrets, Tokens oder Cookies im Code oder Repo, Konfiguration per
  Umgebungsvariablen.
- Eingaben an den API-Grenzen mit Pydantic validieren.

## Umgebungsvariablen

Nur Namen und Zweck, nie Werte. Vorlage: `.env.example`.

| Variable | Pflicht | Beschreibung |
|---|---|---|
| `DATABASE_URL` | ja | PostgreSQL-Verbindungsstring |
| `CORS_ORIGINS` | nein | Erlaubte CORS-Origins, kommagetrennt |
| `RATE_LIMIT_DEFAULT` | nein | Standard-Rate-Limit (z. B. 100/minute) |
| `RATE_LIMIT_MARKET_DATA` | nein | Rate-Limit für Marktdaten (z. B. 20/minute) |
| `LOG_FORMAT` | nein | `json` oder `text` |
| `ENVIRONMENT` | nein | `development` oder `production` |
| `ENABLE_SCHEDULER` | nein | Scheduler nur auf einem Prozess aktivieren |
| `PROVIDER_TIMEOUT_SECONDS` | nein | Timeout für externe Provider-Aufrufe |
| `MAX_BULK_IDENTIFIERS` | nein | Maximale Identifikatoren pro Bulk-Anfrage |
| `MAX_CSV_UPLOAD_BYTES` | nein | Maximale CSV-Upload-Größe in Bytes |
| `MAX_CSV_ROWS` | nein | Maximale Zeilen pro CSV-Upload |
| `MAX_PAGINATION_LIMIT` | nein | Maximale Pagination-Limit |
| `MAX_SEARCH_RESULTS` | nein | Maximale Suchergebnisse pro Anfrage |
| `MAX_REFRESH_PERIOD_DAYS` | nein | Maximaler Zeitraum für Tages-Refreshs in Tagen |
| `DOCS_ENABLED` | nein | `/docs`, `/redoc`, `/openapi.json` in Produktion |

## Bekannte Fallstricke

- Tests laufen gegen eine eigene Test-Datenbank (Name muss auf `_test` enden), siehe `TEST_DATABASE_URL` in der CI.
- Timestamps intern in UTC, Umrechnung nur im Frontend.
- Migration nach Modelländerung über Alembic erzeugen und prüfen (`alembic revision --autogenerate`).
- `.env` enthält keine echten Secrets; `.env.example` als Vorlage verwenden.
- Scheduler (`ENABLE_SCHEDULER`) darf nur auf genau einem Prozess aktiviert werden.

## Commits und PRs

Conventional Commits: `<type>(<scope>): <Beschreibung>`
Types: `feat`, `fix`, `chore`, `test`, `docs`, `refactor`, `perf`, `ci`.
Die Beschreibung nennt die Auswirkung für Nutzer, nicht die Implementierung.
- Gut: `Fix stock list not refreshing after delete`
- Schlecht: `Refactor delete handler in StockTable`
Sprache: Englisch.
Beispiel: `fix(stocks): Refresh the list after deleting items`
