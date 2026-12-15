# Security- & Maintenance-Audit: Stock-Watchlist

**Repository:** `Coding-champ/Stock-Watchlist` (Commit `a0b9870`, Branch `main`)
**Datum:** 15.12.2026 (Aktualisierung des Audits vom 30.11.2026 auf Basis von `5783a90`; seither 48 Commits)
**Umfang:** Backend (FastAPI/SQLAlchemy, ~22.700 LOC Python in 150 Dateien), Frontend (React 19/Vite, ~19.800 LOC JS/JSX in 132 Dateien plus ~10.200 LOC CSS), Skripte, Tests, Abhängigkeiten
**Methodik:** Manuelles Code-Review mit Vermessung aller Fundstellen (Endpunkte, `except`, Limits, Deps). Keine erneute Ausführung von `pip-audit`/`npm audit`/`pytest` in dieser Aktualisierung — die CI führt diese Schritte jetzt bei jedem Push aus (`.github/workflows/ci.yml`); Aussagen zu Advisory-Zahlen beziehen sich auf die gepinnten Versionen. Frühere Audits liegen in `docs/code_reviews/archive/`.

**Status-Legende:** ✅ erledigt · 🟡 teilweise erledigt · ❌ offen

---

## 1. Management Summary

Die Anwendung ist funktional umfangreich und gut dokumentiert. Die Härtung aus dem letzten Audit ist weitgehend umgesetzt: CORS ist auf konkrete Origins beschränkt, die Abhängigkeiten sind aktuell und mit Hashes gepinnt, CI läuft mit Ruff/pytest/ESLint/Vitest/Build und Dependency-Audits, es gibt Rate-Limiting, Security-Header, zentrale Exception-Handler und eine Alembic-Baseline. **Weiterhin nur für den lokalen Einzelplatzbetrieb geeignet** ist die App wegen der fehlenden Authentifizierung: Alle 93 Endpunkte (43 schreibend) inkl. `/admin` sind ohne jede Prüfung offen. Sobald der Server nicht an `127.0.0.1` gebunden ist, kann jeder im Netz Daten lesen, manipulieren, löschen oder die App per Massen-Reload lahmlegen.

| Bereich | Bewertung (vorher) | Bewertung (jetzt) | Kernproblem |
|---|---|---|---|
| Authentifizierung/Autorisierung | Kritisch | **Kritisch (unverändert)** | Keine Auth; alle 93 Endpunkte inkl. `/admin` offen |
| Abhängigkeiten (Python) | Hoch | **Niedrig** ✅ | Aktuelle Versionen, Hash-Lockfiles, `pip-audit` in CI |
| Abhängigkeiten (Frontend) | Hoch (v. a. Dev/Build) | **Niedrig** ✅ | Vite statt CRA, `npm audit` in CI |
| Konfiguration | Mittel–Hoch | **Niedrig–Mittel** 🟡 | CORS behoben; Default-DB-Passwort steht weiterhin im Code (Validator nur für Produktion) |
| Fehlerbehandlung | Mittel | **Niedrig–Mittel** 🟡 | Zentrale Handler vorhanden, `detail=str(e)` entfernt; `/scheduler/status` und Service-`error`-Texte leaken weiterhin |
| Input-Validierung / DoS | Mittel | **Mittel** 🟡 | Rate-Limiting, CSV-Größenlimit, Cache-Limit vorhanden; Bulk-/Reload-Listen und `period`/`interval` weiterhin unbegrenzt bzw. Freitext |
| Reproduzierbarkeit / Build | Hoch | **Niedrig** ✅ | `python-multipart` aufgenommen, Hash-Lockfiles, CI-Build |
| Tests / CI | Hoch | **Niedrig–Mittel** ✅/🟡 | CI vorhanden; 205 Backend-Tests mit `TestClient`, 12 Frontend-Testdateien |
| Code-Wartbarkeit | Mittel | **Mittel** 🟡 | `stocks.py`/`calculated_metrics_service.py` zerlegt; `indices.py` (810 Zeilen) ist der neue größte Router |
| DB-Migrationen | Mittel | **Mittel** 🟡 | Alembic-Baseline existiert, ist aber per `.gitignore` vom Commit ausgeschlossen; 11 Ad-hoc-Skripte parallel |

**Positiv (weiterhin):** Keine Secrets in der Git-Historie gefunden; `.env` ist nicht getrackt; SQL wird parametrisiert (Screener nutzt Whitelist für `ORDER BY`); keine `eval`/`pickle`/`shell=True`; URL-Normalisierung gegen `javascript:`-Links (`backend/app/utils/url_utils.py`); kein `dangerouslySetInnerHTML` im Frontend; React-Query-Devtools nur im Dev-Modus (`import.meta.env.DEV`).

---

## 2. Security-Befunde

### S-1 Keine Authentifizierung / Autorisierung — **Kritisch** ❌ (unverändert)
- **Fundstellen:** Alle Router in `backend/app/routes/*` (93 Endpunkte, davon 43 schreibend: POST/PUT/DELETE). Kein `Depends` mit Auth, kein API-Key, keine Session. Das TODO steht weiterhin im Modell: `"TODO: add user scoping with authentication later"` (`backend/app/models_pkg/core.py`, `ApplicationSetting`).
- **Besonders kritisch:**
  - `/admin/*` (`backend/app/routes/admin.py`, 8 Endpunkte, 7 schreibend): Assets ändern/archivieren/wiederherstellen, Import beliebiger Ticker, `reload-all` startet für **alle** aktiven Assets synchrone yfinance-Abrufe, `reload-selected` ohne Längenlimit für `stock_ids`.
  - `/indices/{ticker}/constituents/import` (CSV-Upload), `DELETE /indices/{ticker}`.
  - `PUT /settings`, Portfolio-, Watchlist- und Alert-CRUD.
  - `/scheduler/status` (`main.py`) gibt weiterhin `{"error": str(e)}` zurück.
- **Risiko:** Sobald der Server nicht nur an `127.0.0.1` gebunden ist (z. B. `--host 0.0.0.0`, Docker, Reverse-Proxy), kann jeder im Netz Daten lesen, manipulieren, löschen oder die App per Massen-Reload/yfinance-Rate-Limit lahmlegen. Das Rate-Limiting (S-7) begrenzt die Geschwindigkeit, ersetzt aber keine Auth.
- **Empfehlung (unverändert):**
  1. Kurzfristig: Server explizit an `127.0.0.1` binden — in `start.sh` bereits umgesetzt (`--host 127.0.0.1` in beiden Modi, mit Warnhinweis im Prod-Modus); Warnhinweis im README fehlt weiterhin.
  2. Mittelfristig: mindestens API-Key/Basic-Auth als globale FastAPI-Dependency (`app = FastAPI(dependencies=[Depends(verify_api_key)])`), Admin-Router separat absichern.
  3. Langfristig: echtes User-Modell (OAuth2/JWT, z. B. `fastapi-users`) mit Mandantentrennung für Watchlists/Portfolios/Settings.

### S-2 Verwundbare Python-Abhängigkeiten — **Niedrig** ✅ erledigt
Alle 28 Findings aus dem letzten Audit sind durch Versionsanhebung behoben. Aktuelle gepinnte Versionen (`requirements.txt`, per `pip-compile` mit Hashes erzeugt):

| Paket | Vorher | Jetzt (gepinnt) | Anmerkung |
|---|---|---|---|
| fastapi | 0.104.1 | 0.167.0 | PYSEC-2024-38 behoben |
| starlette | 0.27.0 | 1.10.0 | 8 Advisories behoben |
| anyio | 3.7.1 | 4.16.0 | behoben |
| requests | 2.31.0 | 2.34.2 | behoben |
| python-dotenv | 1.0.0 | 1.2.4 | behoben |
| python-multipart | fehlte | 0.0.34 | neu aufgenommen (M-1) |

- **Zusätzlich erledigt:** `requirements.in` begrenzt alle direkten Abhängigkeiten mit Obergrenzen (`fastapi>=0.128.8,<1`, `yfinance>=1.8.0,<2` u. a.); `requirements.txt`/`requirements-dev.txt` sind Hash-Lockfiles (`pip install --require-hashes` in CI); Dev- und Prod-Abhängigkeiten sind getrennt (`requirements-dev.in` mit pytest, httpx, ruff, pip-audit); `pip-audit -r requirements.txt` läuft in CI.
- **Verbleibend:** Kein Dependabot/Renovate — Versionsupdates sind manuell.

### S-3 Verwundbare Frontend-Abhängigkeiten — **Niedrig** ✅ erledigt
- **Hauptursache behoben:** Migration von Create React App (`react-scripts` 5.0.1, deprecated) auf **Vite 8** (`@vitejs/plugin-react` 6.3.1) mit React 19.3.1. `setupProxy.js` und `http-proxy-middleware` sind entfallen (Vite-Proxy in `vite.config.mjs`).
- Aktuelle Deps: `@tanstack/react-query` 5.108.7, `react-router-dom` 7.18.7, `recharts` 3.11.3; Dev: ESLint 10, Vitest 5, Testing Library. `npm audit` läuft in CI (ohne `--audit-level`-Schwelle — Findings werden berichtet, blockieren aber nicht).
- **Verbleibend:** Kein Dependabot/Renovate für `frontend/package-lock.json`.

### S-4 CORS: `allow_origins=["*"]` mit `allow_credentials=True` — **Niedrig** ✅ erledigt
- **Jetzt:** `allow_origins=settings.cors_origins` mit Default `localhost:3000`, `127.0.0.1:3000`, `localhost:5173`, `127.0.0.1:5173` (per Env `CORS_ORIGINS` überschreibbar, `config.py`), `allow_credentials=False`, Methoden/Header eingeschränkt (`main.py`).
- Da das Frontend im Prod-Modus vom selben Origin ausgeliefert wird, ist CORS dort nicht nötig; der Vite-Dev-Proxy leitet `/api` ohne Präfix an das Backend weiter.

### S-5 Leaken interner Fehlermeldungen — **Niedrig–Mittel** 🟡 teilweise erledigt
- **Erledigt:** 0× `detail=str(e)` im Backend (vorher 15× allein in `indices.py`). Zentraler Handler in `core/exceptions.py` für `HTTPException`, Validierung (422), Provider-Fehler (502/504/503/501) und unerwartete Fehler (500, generische Meldung + `request_id`); intern wird mit `logger.exception()` geloggt. Die `indices.py`-Handler geben jetzt generische Meldungen zurück („Internal error computing top/flops“ u. a.).
- **Verbleibend:**
  - `/scheduler/status` gibt weiterhin `{"error": str(e)}` zurück (`main.py`).
  - Mehrere Routen geben Service-`error`-Texte unverändert an Clients weiter: `admin.py` (`detail=result.get("error", …)` 2×, plus `failures`-Listen mit `error` je Asset), `indices.py` (`detail=result["error"]`/`result.get("error", …)` 6×). Diese Texte stammen aus den Services (u. a. yfinance-/DB-Fehler) und sollten vor der Ausgabe bereinigt oder generisch ersetzt werden.

### S-6 Default-Credentials & Secret-Handling — **Niedrig–Mittel** 🟡 teilweise erledigt
- **Erledigt:** Konfiguration zentral via `pydantic-settings` (`config.py`, `Settings` mit `model_config`); `.env.example` ist wiederhergestellt und dokumentiert alle Variablen (`DATABASE_URL`, `CORS_ORIGINS`, Rate-Limits, `ENABLE_SCHEDULER`, `DOCS_ENABLED` u. a.); `.env` ist in `.gitignore` und nicht getrackt.
- **Verbleibend:** Der Fallback `postgresql://postgres:postgres@localhost:5432/stock_watchlist` steht weiterhin als Default in `config.py`. Der Validator schlägt nur in Produktion (`ENVIRONMENT=production`) bei leerer URL fehl — mit gesetzter Default-URL ist er wirkungslos. Empfehlung unverändert: `DATABASE_URL` als Pflichtfeld ohne Default (oder Default nur im Dev-Modus), dedizierter DB-User mit minimalen Rechten statt Superuser `postgres`.

### S-7 Fehlende Input-Limits / DoS-Vektoren — **Mittel** 🟡 teilweise erledigt
**Erledigt:**
- **Rate-Limiting:** `slowapi` mit Default-Limit (100/min) und Market-Data-Limit (20/min); 28 `@limiter.limit`-Dekoratoren (alle `stock_data`-Endpunkte, Admin-Reloads, Screener, Bulk-Add, Earnings-Batch u. a.). Prozesslokal (`memory://`) — bei mehreren Workern gilt das Limit je Prozess.
- **CSV-Upload:** Größenlimit vor dem Parsen (`max_csv_upload_bytes`, Default 5 MiB, HTTP 413) in `indices.py`; `max_csv_rows` (3000) ist konfiguriert, wird aber im Import-Pfad nicht geprüft.
- **In-Memory-Cache:** `SimpleCache` mit `max_size=1000`, LRU-Eviction, `RLock` und Ablauf beim Zugriff (`in_memory_cache.py`).
- **Earnings-Batch:** `POST /stocks/earnings-batch` prüft `len(stock_ids) > max_bulk_identifiers` (100).

**Verbleibend:**
- **Unbegrenzte Listen:** `BulkStockAddRequest.identifiers` (`schemas_pkg/stocks.py`: `List[str]` ohne `max_length`) und `StockBulkService.bulk_add` prüfen die Länge nicht — tausende synchrone yfinance-Calls in einem Request sind weiterhin möglich (nur durch das Rate-Limit des Endpunkts gebremst). `/admin/assets/reload-selected` (`stock_ids: List[int] = Body(...)`) hat ebenfalls kein Längenlimit; `reload-all` lädt alle aktiven Assets synchron.
- **Unbegrenzte `limit`-Parameter:** `crud_read.py`, `stock_data.py`, `fundamentals_peers.py` definieren `limit: int` ohne `le=` (0× `Query(le=` in diesen Dateien). Die Settings `max_pagination_limit`, `max_search_results` und `max_refresh_period_days` sind definiert, werden aber nirgends im Code verwendet.
- **Freitext statt Enum:** `period`/`interval` sind weiterhin `str` (31 bzw. 17 Fundstellen in Routen/Schemas/Services) und werden ungeprüft an yfinance/Services durchgereicht; `weight_method` in `indices.py` ist Freitext (`Query("market_cap")`); `ApplicationSettingsUpdate.theme`/`default_page` akzeptieren beliebige Strings (`schemas_pkg/settings.py`). `Literal` wird nur vereinzelt genutzt (u. a. `identifier_type`, `log_format`).
- **Synchrone Schwerlast in Request-Threads:** `reload-all`, `bulk-add`, Peer-Berechnung blockieren weiterhin den Threadpool; Hintergrund-Jobs fehlen (der Provider hat jetzt Timeouts/Retries/Circuit Breaker, die Handler rufen ihn aber synchron auf).

### S-8 Fehlende Security-Header & Härtung — **Niedrig** 🟡 weitgehend erledigt
- **Erledigt:** `SecurityHeadersMiddleware` setzt `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy` und `Permissions-Policy`; CSP ist im Report-Only-Modus aktiv (`Content-Security-Policy-Report-Only`, Kommentar: erst nach Frontend-Verifikation erzwingen). `/docs`, `/redoc`, `/openapi.json` sind per `DOCS_ENABLED` abschaltbar (Default: an). `start.sh` bindet explizit an `127.0.0.1` und trennt Dev (`--reload`) von Prod (ohne `--reload`). `setupProxy.js` ist mit Vite entfallen.
- **Verbleibend:** CSP nur Report-Only (kein Schutz, solange nicht enforced); `NoCacheMiddleware` deckt `/settings` weiterhin nicht ab (Präfixliste in `core/middleware.py` ohne `/settings`); Docs-Default ist aktiv.

### S-9 Externe Datenquelle als Vertrauensgrenze — **Niedrig** ❌ offen
- Daten aus yfinance (z. B. `business_summary`, Website-URLs) werden gespeichert und im Frontend angezeigt. React escaped Text standardmäßig, URLs werden normalisiert (gut, `url_utils.py` blockt `javascript:`/`data:`/`vbscript:`/`mailto:` und strippt Query/Fragment).
- **CSV-Injection weiterhin offen:** `escapeCell` in `frontend/src/utils/csvUtils.js` quotet nur Anführungszeichen; Zellen, die mit `=`, `+`, `-`, `@` beginnen, werden nicht escaped. Beim Export (CSV) kann eine bösartige Zelle in Tabellenkalkulationen Formeln auslösen.

---

## 3. Maintenance-Befunde

### M-1 Anwendung startet bei frischer Installation nicht — **Niedrig** ✅ erledigt
- `python-multipart` ist in `requirements.in` aufgenommen (gepinnt: 0.0.34) und wird per Hash-Lockfile installiert; CI installiert mit `--require-hashes` und führt `pytest` aus — ein Importfehler würde die Pipeline brechen.

### M-2 Keine CI/CD, keine automatisierten Qualitäts-Gates — **Niedrig–Mittel** 🟡 weitgehend erledigt
- **Erledigt:** `.github/workflows/ci.yml` mit Backend-Job (Postgres-16-Service, `pip install --require-hashes`, Ruff, pytest, `pip-audit`) und Frontend-Job (`npm ci`, ESLint `--max-warnings=0`, Vitest, Production Build, `npm audit`) bei Push auf `main` und Pull Requests.
- **Verbleibend:** Ruff prüft nur Fehler-Regeln (`E9/F63/F7/F82` in `ruff.toml`) — kein Format-Check, keine Stil-/Komplexitätsregeln; kein mypy, kein Prettier, kein pre-commit; `npm audit` ohne Schwelle (blockiert nicht); kein Dependabot/Renovate.

### M-3 Test-Suite ist veraltet und teilweise kaputt — **Niedrig–Mittel** ✅/🟡 erledigt bzw. gebessert
- **Erledigt:** Die Suite ist konsolidiert (`7385fab`): 41 Dateien in `tests/` (`tests/api/` 11, `tests/unit/` 27, plus `conftest`/`__init__`), 205 Testfunktionen, alle mit `assert`. `pytest.ini` (`testpaths = tests/api tests/unit`) und `tests/api/conftest.py` mit `TestClient` und Test-DB existieren; kein Test spricht mehr einen laufenden Server per `requests` an (0× `requests.` in `tests/`). Test-Abhängigkeiten sind deklariert (`requirements-dev.in`: pytest 9, httpx ≥0.28.1 — kompatibel zum aktuellen Starlette). Die Debug-Skripte liegen jetzt in `tools/debug/`.
- **Verbleibend:** Keine Coverage-Messung; die großen Router (`indices.py`, `stock_data.py`) haben keine dedizierten API-Tests; yfinance wird in API-Tests nicht durchgängig gemockt. Ob die Suite aktuell grün läuft, entscheidet die CI (in dieser Aktualisierung nicht ausgeführt).

### M-4 Datenbank-Migrationen uneinheitlich — **Mittel** 🟡 teilweise erledigt
- **Erledigt:** `alembic/` existiert mit `env.py` (liest `DATABASE_URL` aus den Settings, `target_metadata=Base.metadata`) und `versions/0001_baseline.py`; `Base.metadata.create_all` wird im Backend-Code nicht mehr aufgerufen (nur noch in der Baseline-Migration selbst).
- **Verbleibend:** `alembic/versions/` steht weiterhin in `.gitignore` (Zeile 56) — die Baseline ist lokal vorhanden, aber **nicht getrackt** (`git ls-files alembic` zeigt nur `env.py` und `script.py.mako`); ein frischer Clone kann `alembic upgrade head` nicht ausführen. Parallel liegen weiterhin 11 Ad-hoc-Skripte in `backend/app/migrations/` (plus `rollback_migration.py`/`verify_migration.py`) ohne Versionstabelle. Empfehlung: `alembic/versions/` aus `.gitignore` entfernen und die Baseline committen, Ad-hoc-Skripte als erledigt archivieren.

### M-5 Sehr große Module und hochkomplexe Funktionen — **Mittel** 🟡 teilweise erledigt
- **Dateigrößen (jetzt):** `routes/stocks.py` 14 Zeilen (Fassade, vorher 2.629), `services/calculated_metrics_service.py` 64 (Fassade, vorher 1.693), `StockTable.js` 421 (vorher 1.551), `StockChart.js` 379 (vorher 1.261), `stock-detail/CalculatedMetricsTab.js` 170 (vorher 1.187), `StockDetailPage.js` 263 (vorher 1.038). Neu größte Dateien: `routes/indices.py` 810 Zeilen (19 Endpunkte), `routes/stock_data.py` 664, `App.js` 641, `App.css` 1.385 (unverändert).
- **Längste Funktionen (AST-vermessen, Auswahl):** `calculate_index_statistics` 272, `build_query_parts` 264, `calculate_all_metrics` 244, `get_stock_calendar_and_earnings` 227, `get_extended_stock_data` 173, `calculate_chart_metrics_for_display` 172, `get_stock_detailed` 162, `get_stock_with_calculated_metrics` 157 Zeilen. Die früheren F-Rang-Funktionen (`get_chart_data` CC 160, `get_stock_peers` CC 88) sind zerlegt (`get_chart_data` jetzt 72 Zeilen in der Pipeline aus `price_periods`/`price_loading`/`price_indicators`/`price_serialization`).
- **Duplikate:** Die 3× kopierten `_to_int_safe`/`_to_float_safe` in `stocks.py` sind entfernt (0 Definitionen im Backend). Business-Logik liegt jetzt überwiegend in Services; `indices.py` und die `stocks_subrouters/` enthalten aber weiterhin Berechnungs- und Merge-Logik in den Handlern.

### M-6 Deprecations / Zukunftsfähigkeit — **Mittel** 🟡 teilweise erledigt
- ✅ `@app.on_event` → `lifespan` (0 Vorkommen).
- ✅ `react-scripts` (CRA) → Vite (S-3).
- 🟡 `sqlalchemy.ext.declarative.declarative_base` weiterhin in `database.py` (2 Fundstellen inkl. Import); SQLAlchemy ist auf 2.0.59 angehoben, der 1.x-Stil (`Column`, `db.query` 175×) bleibt.
- 🟡 Pydantic `class Config:` weiterhin 11× in `schemas_pkg/` (nur `config.py` nutzt `model_config`); `.dict()` ist verschwunden (0×).
- ❌ `datetime.utcnow()` weiterhin 29× (davon 27 außerhalb der Migrationen; deprecated seit Python 3.12, liefert naive Datetimes) → `datetime.now(timezone.utc)`.

### M-7 Fehlerbehandlung & Logging — **Mittel** 🟡 teilweise erledigt
- 237× `except Exception` im Backend (vorher 289×), 2× nacktes `except:` (`fundamental_data_service.py`, `time_series_utils.py`); ca. 21× `except Exception: pass` (Schwerpunkt `yfinance/financial_data.py`). Viele Fehler werden geloggt und mit Default-Werten weitergemacht → stille Datenfehler bleiben schwer auffindbar.
- `print()` nur noch in `migrations/verify_migration.py` (27×, Skript) — im Produktivcode durch Logger ersetzt.
- Strukturierte Logs vorhanden (`core/logging.py`: JSON-Formatter mit `request_id`, `exception`-Feld; Text-Format per Settings). Gemischte Sprachen in Logs/Kommentaren (Deutsch/Englisch) bleiben.

### M-8 Konfiguration & Startverhalten — **Mittel** 🟡 teilweise erledigt
- **Erledigt:** Startup-Logik im `lifespan`-Context-Manager (`main.py`): Default-Portfolio-Bootstrap und Scheduler-Start/-Stop mit Fehlerbehandlung (`logger.exception` + Abbruch beim Scheduler-Fehler); `create_all` beim Import entfernt. Scheduler per `ENABLE_SCHEDULER` abschaltbar (Default: aus).
- **Verbleibend:**
  - APScheduler läuft weiterhin im Webprozess: bei mehreren Uvicorn-Workern mit aktiviertem Scheduler läuft der Alert-Job mehrfach parallel (kein Lock, kein eigener Prozess).
  - Hartkodierter Pfad `frontend_build_path = "frontend/build"` (relativ zum Arbeitsverzeichnis) → funktioniert nur, wenn aus dem Repo-Root gestartet. Zudem prüft `main.py` auf `frontend/build/static`, Vite schreibt aber nach `frontend/build/assets` — der `/static`-Mount wird nie aktiviert; die `index.html` wird unter `/` ausgeliefert, ihre Assets (`/assets/...`) haben keine Route und dürften im Prod-Betrieb nicht laden (aus dem Code abgeleitet, nicht getestet).
  - Liste der No-Cache-Pfade in `NoCacheMiddleware` ist manuell gepflegt (`/settings` fehlt weiterhin).
  - Kein gemeinsames API-Präfix (`/api/v1`): Die Router hängen ohne Präfix an der App; Dev-Proxy (`/api` → Backend ohne Präfix) und Prod (gleicher Origin, Basis `''`) funktionieren über `config.js`, sind aber zwei verschiedene Modelle.

### M-9 Repository-Hygiene & Dokumentation — **Niedrig–Mittel** 🟡 teilweise erledigt
- 41 Markdown-Dateien unter `docs/` (vorher 32); die alten Audits sind nach `docs/code_reviews/archive/` verschoben, dazu `docs/api_route_inventory.md` und `docs/implementation_plans/` (6 Pläne). Die Übersicht in `docs/code_reviews/README.md` verweist noch auf die alten Pfade (Stand November 2025) und ist zu aktualisieren.
- Keine `LICENSE`-Datei, keine `CONTRIBUTING.md`; ein Changelog existiert (`docs/changelog.md`, gepflegt). API-Version weiterhin fest `1.0.0`.
- Keine Containerisierung (`Dockerfile`/`docker-compose.yml` fehlen weiterhin) für Postgres + App → aufwändiges Onboarding.
- Commit-Messages sind überwiegend spezifisch (letzte 15 Commits ausnahmslos aussagekräftig); `scripts/update_index_weights.ps1` nur für Windows, `tests/run_tests.bat` und `.sh` parallel gepflegt (beide vorhanden).
- Große Sample-Daten (`data/sample_data/sample_chart_data.json`, 4.325 Zeilen) liegen weiterhin im Repo.

---

## 4. Priorisierter Maßnahmenplan

### Sofort (≤ 1 Tag)
1. Server explizit an `127.0.0.1` binden ✅ (`start.sh` umgesetzt), Warnhinweis im README ergänzen (S-1).
2. `/scheduler/status` und Service-`error`-Texte in `admin.py`/`indices.py` bereinigen.

### Kurzfristig (1–2 Wochen)
7. API-Key-Auth als globale Dependency, Admin-Router zusätzlich absichern (S-1) — **weiterhin offen, höchster Hebel**.
8. Input-Validierung vervollständigen: `max_length` für `identifiers`/`stock_ids` und Prüfung in `StockBulkService`, `le=` für `limit`-Parameter, `max_csv_rows` im Import prüfen, Enums/`Literal` für `period`/`interval`/`weight_method`/`theme`/`default_page` (S-7). Die Settings `max_pagination_limit`/`max_search_results`/`max_refresh_period_days` verdrahten oder entfernen.
9. ~~CI-Pipeline (Lint, Tests mit Postgres, `pip-audit`, `npm audit`)~~ ✅ erledigt; offen: Dependabot/Renovate, `npm audit --audit-level=high` als Gate, Ruff-Regelsatz erweitern (M-2).
10. ~~Defekte Tests reparieren, yfinance mocken, Test-Abhängigkeiten deklarieren (M-3)~~ ✅ erledigt; offen: Coverage-Messung.

### Mittelfristig (1–3 Monate)
12. Alembic sauber einführen, `create_all` entfernen (M-4) — 🟡 Baseline existiert, aber `alembic/versions/` aus `.gitignore` entfernen und committen; Ad-hoc-Skripte archivieren.
14. `routes/stocks.py` und `calculated_metrics_service.py` zerlegen (M-5) — ✅ erledigt; offen: `routes/indices.py` (810 Zeilen) zerlegen, `response_model` für 16 `indices`- und 5 `stock_data`-Endpunkte ergänzen.
15. Deprecations beheben (`lifespan` ✅, SQLAlchemy 2.0-Stil, Pydantic `ConfigDict`, `datetime.now(timezone.utc)`) (M-6).
16. Begrenzter TTL-Cache ✅, Rate-Limiting ✅, Langläufer als Background-Jobs (S-7) — offen.
17. Docker-Compose für reproduzierbares Setup, Security-Header ✅ (CSP-Enforcement offen), Docs in Prod deaktivierbar ✅ (S-8, M-9).

### Langfristig
18. Benutzerverwaltung mit Mandantentrennung (Watchlists, Portfolios, Settings pro User) (S-1).
19. Scheduler aus dem Webprozess herauslösen (M-8).
20. Doku konsolidieren (`docs/code_reviews/README.md` aktualisieren), Lizenz, Changelog ✅ vorhanden, API-Versionierung (`/api/v1`) (M-9).

---

## 5. Anhang: Rohdaten

**Python-Abhängigkeiten:** `requirements.txt` (Hash-Lockfile, `pip-compile` mit Python 3.14): fastapi 0.167.0, starlette 1.10.0, anyio 4.16.0, requests 2.34.2, python-dotenv 1.2.4, python-multipart 0.0.34, sqlalchemy 2.0.59, pydantic 2.14.4, yfinance 1.8.0, slowapi 0.1.10. `pip-audit` läuft in CI; keine erneute Advisory-Zählung in dieser Aktualisierung.

**Frontend-Abhängigkeiten:** Vite 8.4.2, React 19.3.1, `@tanstack/react-query` 5.108.7, `react-router-dom` 7.18.7, `recharts` 3.11.3; Dev: ESLint 10.17.0, Vitest 5.1.2. `npm audit` läuft in CI.

**Tests:** Backend 205 Testfunktionen in 41 Dateien (`tests/api/` + `tests/unit/`, `TestClient`, `conftest.py`); Frontend 12 Testdateien mit 39 `it`/`test`-Fällen. CI führt `pytest` gegen Postgres-16-Service und `vitest run` aus.

**Weitere Kennzahlen:** 93 API-Endpunkte (43 schreibend), 0 mit Authentifizierung; 237× `except Exception` (2× nacktes `except:`); 29× `datetime.utcnow()`; 27× `print()` (nur in `migrations/verify_migration.py`); 0× `detail=str(e)`; 11× `class Config:`; 175× `db.query(`.
