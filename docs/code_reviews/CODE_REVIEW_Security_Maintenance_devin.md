# Security- & Maintenance-Audit: Stock-Watchlist

**Repository:** `Coding-champ/Stock-Watchlist` (Commit `5783a90`, Branch `main`)
**Datum:** 30.11.2026
**Umfang:** Backend (FastAPI/SQLAlchemy, ~20.400 LOC Python), Frontend (React/CRA, ~19.700 LOC JS), Skripte, Tests, Abhängigkeiten, Git-Historie
**Methodik:** Manuelles Code-Review, `pip-audit` (Python-Abhängigkeiten), `npm audit` (Frontend), `radon` (Komplexität), Testlauf mit `pytest`, Suche nach Secrets in der Git-Historie

---

## 1. Management Summary

Die Anwendung ist funktional umfangreich und gut dokumentiert, ist aber aktuell **nur für den lokalen Einzelplatzbetrieb geeignet**. Für jede Form von Netzwerk-Exposition (LAN, Server, Cloud) fehlen grundlegende Sicherheitsmechanismen.

| Bereich | Bewertung | Kernproblem |
|---|---|---|
| Authentifizierung/Autorisierung | Kritisch | Keine Auth; alle 91 Endpunkte inkl. `/admin` offen |
| Abhängigkeiten (Python) | Hoch | 28 bekannte Schwachstellen in 6 Paketen (FastAPI/Starlette veraltet) |
| Abhängigkeiten (Frontend) | Hoch (v. a. Dev/Build) | 63 Schwachstellen (3 critical, 36 high), Ursache v. a. `react-scripts` 5.0.1 |
| Konfiguration | Mittel–Hoch | CORS `*` + Credentials, Default-DB-Passwort im Code |
| Fehlerbehandlung | Mittel | Interne Exceptions werden an Clients zurückgegeben |
| Input-Validierung / DoS | Mittel | Unbegrenzte Listen, Limits, Uploads, unbeschränkter Cache |
| Reproduzierbarkeit / Build | Hoch | App startet bei frischer Installation nicht (`python-multipart` fehlt) |
| Tests / CI | Hoch | Keine CI; 32 failed + 15 errors von 105 Tests; veraltete Tests |
| Code-Wartbarkeit | Mittel | Sehr große Module/Funktionen, Duplikate, Deprecations |
| DB-Migrationen | Mittel | Alembic konfiguriert, aber nicht vorhanden; ad-hoc Skripte + `create_all` |

**Positiv:** Keine Secrets in der Git-Historie gefunden; SQL wird parametrisiert (Screener nutzt Whitelist für `ORDER BY`); keine `eval`/`pickle`/`shell=True`; URL-Normalisierung gegen `javascript:`-Links (`backend/app/utils/url_utils.py`); kein `dangerouslySetInnerHTML` im Frontend; React-Query-Devtools nur im Dev-Modus.

---

## 2. Security-Befunde

### S-1 Keine Authentifizierung / Autorisierung — **Kritisch**
- **Fundstellen:** Alle Router in `backend/app/routes/*` (91 Endpunkte, davon 41 schreibend: POST/PUT/DELETE). Kein `Depends` mit Auth, kein API-Key, keine Session. Selbst im Modell steht: `"TODO: add user scoping with authentication later"` (`backend/app/models/__init__.py`).
- **Besonders kritisch:**
  - `/admin/*` (`backend/app/routes/admin.py`): Assets ändern/archivieren, Import beliebiger Ticker, `reload-all` startet für **alle** Assets synchrone yfinance-Abrufe.
  - `/indices/{ticker}/constituents/import` (CSV-Upload), `DELETE /indices/{ticker}`.
  - `PUT /settings`, Portfolio-, Watchlist- und Alert-CRUD.
  - `/scheduler/status` gibt interne Exception-Texte aus.
- **Risiko:** Sobald der Server nicht nur an `127.0.0.1` gebunden ist (z. B. `--host 0.0.0.0`, Docker, Reverse-Proxy), kann jeder im Netz Daten lesen, manipulieren, löschen oder die App per Massen-Reload/yfinance-Rate-Limit lahmlegen.
- **Empfehlung:**
  1. Kurzfristig: in Doku und `start.sh` explizit `--host 127.0.0.1` setzen; Warnhinweis im README.
  2. Mittelfristig: mindestens API-Key/Basic-Auth als globale FastAPI-Dependency (`app = FastAPI(dependencies=[Depends(verify_api_key)])`), Admin-Router separat absichern.
  3. Langfristig: echtes User-Modell (OAuth2/JWT, z. B. `fastapi-users`) mit Mandantentrennung für Watchlists/Portfolios/Settings.

### S-2 Verwundbare Python-Abhängigkeiten — **Hoch**
`pip-audit -r requirements.txt` meldet **28 Schwachstellen in 6 Paketen**:

| Paket | Version | Behoben in | Anmerkung |
|---|---|---|---|
| fastapi | 0.104.1 | ≥ 0.109.1 | PYSEC-2024-38 (ReDoS im Multipart/Form-Parsing) |
| starlette | 0.27.0 | ≥ 0.40 / 0.47.2 / 1.x | 8 Advisories (u. a. DoS im Multipart-Parsing, relevant wegen CSV-Upload) |
| anyio | 3.7.1 | 4.14.2 | 2 Advisories |
| requests | 2.31.0 | ≥ 2.33.0 | 3 Advisories (u. a. Zertifikatsprüfung, `.netrc`-Credential-Leak) |
| python-dotenv | 1.0.0 | 1.2.2 | 1 Advisory |
| soupsieve | 2.10 (transitiv) | 3.0.2 / 4.0.0 | 3 Advisories |

- **Zusätzlich:** `yfinance`, `pandas`, `numpy`, `scipy`, `lxml` sind nur mit `>=` angegeben → nicht reproduzierbare Builds; ein neues Major-Release (z. B. yfinance-API-Änderungen, NumPy 2) kann die App ohne Code-Änderung brechen.
- **Empfehlung:** FastAPI auf aktuelle Version heben (zieht Starlette/anyio nach), `requests` ≥ 2.33, `python-dotenv` ≥ 1.2.2. Lockfile einführen (`pip-tools`/`uv lock`/Poetry) mit Hashes; Dev- und Prod-Abhängigkeiten trennen. `pip-audit` in CI.

### S-3 Verwundbare Frontend-Abhängigkeiten — **Hoch (überwiegend Build/Dev)**
`npm audit`: **63 Schwachstellen** (3 critical, 36 high, 13 moderate, 11 low).
- Critical: `proxy-addr`, `shell-quote`, `websocket-driver`; High u. a.: `webpack-dev-server` (Quellcode-Diebstahl über bösartige Website während `npm start`), `serialize-javascript` (RCE), `node-forge`, `lodash`, `jsonpath`, `postcss`, `nth-check`, `ws`, `http-proxy-middleware`.
- **Hauptursache:** `react-scripts@5.0.1` (Create React App) ist **offiziell deprecated** und wird nicht mehr gepflegt; viele Fixes sind nur über einen Toolchain-Wechsel erreichbar (`npm audit` schlägt `react-scripts@0.0.0` vor = keine echte Lösung).
- **Einordnung:** Die meisten Pakete landen nicht im ausgelieferten Bundle, betreffen aber Entwicklerrechner (Dev-Server) und die Build-Pipeline (Supply-Chain).
- **Empfehlung:** Migration auf **Vite** (oder Next.js). Bis dahin `npm audit fix` (ohne `--force`) für transitive Fixes; `http-proxy-middleware` explizit als devDependency deklarieren (wird in `frontend/src/setupProxy.js` genutzt, aber nicht in `package.json` gelistet).

### S-4 CORS: `allow_origins=["*"]` mit `allow_credentials=True` — **Mittel–Hoch**
- **Fundstelle:** `backend/app/main.py` (CORSMiddleware).
- **Risiko:** Jede Website, die ein Nutzer besucht, kann per JavaScript die lokale API (`http://localhost:8000`) ansprechen und Daten lesen bzw. ändern (Watchlists löschen, Admin-Aktionen). In Kombination mit S-1 ist dies auch bei rein lokalem Betrieb ausnutzbar (Cross-Site-Angriffe auf localhost). Zudem ist die Kombination `*` + Credentials laut CORS-Spec ungültig; Starlette spiegelt dann den `Origin`-Header, was faktisch jeden Origin erlaubt.
- **Empfehlung:** Origins per Env-Variable konfigurieren (z. B. `CORS_ORIGINS=http://localhost:3000`), `allow_credentials=False`, Methoden/Header einschränken. Da das Frontend im Prod-Modus vom selben Origin ausgeliefert wird, ist CORS dort gar nicht nötig.

### S-5 Leaken interner Fehlermeldungen — **Mittel**
- **Fundstellen:** 15× `HTTPException(status_code=500, detail=str(e))` in `backend/app/routes/indices.py`; `/scheduler/status` gibt `{"error": str(e)}` zurück; weitere Routen geben yfinance-/DB-Fehlertexte in `detail` aus (`admin.py`, `HistoricalPriceService`-Fehler).
- **Risiko:** Preisgabe von SQL-Statements, Tabellen-/Spaltennamen, Dateipfaden, DB-Hostnamen (Information Disclosure).
- **Empfehlung:** Globalen Exception-Handler einführen, intern mit `logger.exception()` loggen und generische Meldung + Korrelations-ID zurückgeben.

### S-6 Default-Credentials & Secret-Handling — **Mittel**
- **Fundstellen:** `backend/app/database.py`, `scripts/run_migration.py`, weitere Skripte: Fallback `postgresql://postgres:postgres@localhost:5432/stock_watchlist`.
- **Risiko:** Ermutigt Betrieb mit Standardpasswort und Superuser `postgres`; App startet stillschweigend mit Defaults statt fehlzuschlagen.
- Die früher vorhandene `.env.example` wurde gelöscht (Commit `e68c608`) → neue Nutzer wissen nicht, welche Variablen nötig sind (`DATABASE_URL`, `ENABLE_SCHEDULER`, `REACT_APP_API_BASE`, `REACT_APP_API_TARGET`).
- **Positiv:** `.env` ist in `.gitignore`, keine Secrets in der Historie gefunden.
- **Empfehlung:** Konfiguration zentral via `pydantic-settings` (ist bereits Abhängigkeit, aber ungenutzt), `DATABASE_URL` als Pflichtfeld ohne Default; `.env.example` wiederherstellen; dedizierter DB-User mit minimalen Rechten.

### S-7 Fehlende Input-Limits / DoS-Vektoren — **Mittel**
- **Unbegrenzte Listen:** `BulkStockAddRequest.identifiers` und `/admin/assets/reload-selected` (`stock_ids`) ohne Max-Länge → tausende synchrone yfinance-Calls in einem Request (blockiert Worker, Rate-Limit/IP-Sperre bei Yahoo).
- **Unbegrenzte `limit`-Parameter:** `stocks.py` (`/search-db/`, `/{id}/peers`), `stock_data.py` (Zeilen 324, 439) ohne `le=`.
- **Freitext statt Enum:** `period`/`interval` in `AdminAssetImport`, `/stock-data/...`-Routen, `weight_method` werden ungeprüft an yfinance bzw. Services durchgereicht → Fehler/500er, unnötige Last; `ApplicationSettingsUpdate.theme`/`default_page` akzeptieren beliebige Strings.
- **CSV-Upload** (`indices.py`): komplette Datei wird ohne Größenlimit in den Speicher gelesen (`await file.read()`), keine Prüfung von Content-Type/Zeilenanzahl.
- **In-Memory-Cache** (`backend/app/services/in_memory_cache.py`): unbegrenztes Dict, abgelaufene Einträge werden nur beim Lesen entfernt; Keys enthalten Nutzereingaben (Ticker, Period) → Speicherwachstum.
- **Synchrone Schwerlast in Request-Threads:** `reload-all`, `bulk-add`, Peer-Berechnung blockieren den Threadpool.
- **Empfehlung:** `Literal[...]`/Enums für `period`, `interval`, `method`, `theme`, `default_page`; `Field(max_length=…)`/`conlist(max_length=…)`; `Query(le=…)`; Upload-Größe begrenzen (z. B. 1 MB) und streamen; `cachetools.TTLCache(maxsize=…)`; Langläufer als Background-Job (APScheduler ist vorhanden); Rate-Limiting (z. B. `slowapi`).

### S-8 Fehlende Security-Header & Härtung — **Niedrig–Mittel**
- Kein `Content-Security-Policy`, `X-Content-Type-Options`, `X-Frame-Options`/`frame-ancestors`, `Referrer-Policy` für das ausgelieferte React-Frontend.
- `/docs`, `/redoc`, `/openapi.json` sind immer aktiv → vollständige API-Karte für Angreifer.
- `start.sh` startet mit `--reload` (Dev-Modus) — sollte nicht für Betrieb genutzt werden.
- `setupProxy.js` loggt mit `logLevel: 'debug'` alle proxied Requests.
- **Empfehlung:** Security-Header-Middleware, Docs per Env-Flag in Produktion abschaltbar, separates Prod-Startskript (`uvicorn --workers N --host 127.0.0.1` hinter Reverse-Proxy mit TLS).

### S-9 Externe Datenquelle als Vertrauensgrenze — **Niedrig**
- Daten aus yfinance (z. B. `business_summary`, Website-URLs) werden gespeichert und im Frontend angezeigt. React escaped Text standardmäßig, URLs werden normalisiert (gut). Beim Export (`html2canvas`, CSV-Export in `frontend/src/utils/csvUtils.js`) sollte auf **CSV-Injection** geachtet werden (Zellen, die mit `=`, `+`, `-`, `@` beginnen, escapen).

---

## 3. Maintenance-Befunde

### M-1 Anwendung startet bei frischer Installation nicht — **Hoch**
- `pip install -r requirements.txt` und anschließend `import backend.app.main` schlägt fehl: `Form data requires "python-multipart" to be installed` — ausgelöst durch den `UploadFile`-Endpunkt in `backend/app/routes/indices.py`. Das Paket fehlt in `requirements.txt`.
- **Empfehlung:** `python-multipart` aufnehmen; Smoke-Test „App importierbar“ in CI.

### M-2 Keine CI/CD, keine automatisierten Qualitäts-Gates — **Hoch**
- Kein `.github/workflows`, kein Pre-Commit, kein Linter/Formatter für Python (kein `ruff`/`black`/`mypy`), keine Typprüfung im Frontend.
- **Empfehlung:** GitHub Actions mit: `ruff` + `ruff format --check`, `pytest` gegen Postgres-Service-Container, `pip-audit`, `npm ci && npm test && npm run build`, `npm audit --audit-level=high`; Dependabot/Renovate aktivieren.

### M-3 Test-Suite ist veraltet und teilweise kaputt — **Hoch**
Testlauf (`pytest tests`, ohne Netz/Postgres, `httpx<0.28`): **58 passed, 32 failed, 15 errors**.
- **Echte Regressionen/veraltete Tests (unabhängig von der Umgebung):**
  - `tests/test_screener_query_builder.py`: `ValueError: too many values to unpack (expected 3)` — `build_query_parts` liefert inzwischen 4 Werte.
  - `tests/test_service_calculated_metrics.py`: erwartete Keys (`beta_adjusted_metrics`, `week_52_metrics`, `value_metrics`, `stochastic`, `risk_adjusted_performance`) existieren nicht mehr im Ergebnis.
- **Umgebungsabhängig:** Mehrere Tests benötigen einen laufenden Server auf `localhost:8000` (`tests/run_all_tests.py`, `test_update_market_data.py`, `test_api.py`), echte yfinance-Netzwerkzugriffe oder Postgres-spezifisches SQL (JSONB).
- **Nicht deklarierte Test-Abhängigkeiten:** `pytest`, `httpx` fehlen in den Requirements; mit aktuellem `httpx` (≥ 0.28) scheitert `TestClient` von Starlette 0.27 (`TypeError: Client.__init__()`).
- Viele Dateien in `tests/` sind keine Tests, sondern Debug-Skripte (`debug_env.py`, `debug_api_data.py`, `quick_test.py`, `check_warmup_get_chart.py`, `unit_tests/debug_peers_call.py`), teilweise mit `print`-Ausgaben statt Assertions.
- Frontend: nur 4 Testdateien bei ~19.700 LOC.
- **Empfehlung:** Tests an aktuelle APIs anpassen; yfinance konsequent mocken; `conftest.py` mit Test-DB (Postgres via Docker/Testcontainers); Integrationstests über `TestClient` statt laufendem Server; Debug-Skripte nach `tools/` verschieben; Coverage-Messung einführen.

### M-4 Datenbank-Migrationen uneinheitlich — **Mittel–Hoch**
- `alembic.ini` verweist auf `script_location = alembic`, das Verzeichnis existiert nicht; `alembic/versions/` steht sogar in `.gitignore`.
- Stattdessen: Ad-hoc-Skripte in `backend/app/migrations/` (Python + eine `.sql`), `scripts/run_migration.py`, `backup_migration.py`, `rollback_migration.py` sowie `Base.metadata.create_all()` beim App-Start (`main.py`).
- **Risiko:** Kein nachvollziehbarer Schema-Stand, `create_all` legt neue Tabellen an, ändert aber keine bestehenden Spalten → Schema-Drift zwischen Installationen; keine verlässlichen Rollbacks.
- **Empfehlung:** Alembic tatsächlich initialisieren, Baseline-Revision aus aktuellem Schema erzeugen, `alembic/versions/` aus `.gitignore` entfernen, `create_all` beim Start entfernen.

### M-5 Sehr große Module und hochkomplexe Funktionen — **Mittel**
- **Dateigrößen:** `routes/stocks.py` 2.629 Zeilen (28 Endpunkte), `services/calculated_metrics_service.py` 1.693, `frontend/src/components/StockTable.js` 1.551, `StockChart.js` 1.261, `CalculatedMetricsTab.js` 1.187, `StockDetailPage.js` 1.038, `App.css` 1.384.
- **Zyklomatische Komplexität (radon, Rang F = > 40):**

| Funktion | CC |
|---|---|
| `get_chart_data` | 160 |
| `get_stock_peers` | 88 |
| `get_stock_detailed` | 73 |
| `get_stock_with_calculated_metrics` | 61 |
| `get_fundamentals_timeseries` | 60 |
| `calculate_chart_metrics_for_display` | 56 |
| `get_chart_with_indicators` | 48 |
| `get_stock_extended_data` | 47 |
| `list_stocks_performance` | 45 |

- Business-Logik steckt in Route-Handlern statt in Services (z. B. `stocks.py`).
- **Duplikate:** `_to_int_safe`/`_to_float_safe` sind 3× als verschachtelte Funktionen in `stocks.py` definiert (6 Definitionen); ähnliche Mapping-Logik für Extended-Data in mehreren Endpunkten.
- **Empfehlung:** `stocks.py` nach Domänen aufteilen (CRUD, Market Data, Fundamentals, Peers, Seasonality); Funktionen mit CC > 20 schrittweise zerlegen; gemeinsame Helfer nach `backend/app/utils/` verschieben.

### M-6 Deprecations / Zukunftsfähigkeit — **Mittel**
- `@app.on_event("startup"/"shutdown")` → deprecated, Umstieg auf `lifespan`.
- `sqlalchemy.ext.declarative.declarative_base` → `sqlalchemy.orm.declarative_base` bzw. `DeclarativeBase` (2.0-Stil).
- Pydantic-v1-Stil (`class Config:`) in Schemas → `model_config = ConfigDict(...)` (wird in Pydantic v3 entfernt).
- 55× `datetime.utcnow()` (deprecated seit Python 3.12, liefert naive Datetimes) → `datetime.now(timezone.utc)`.
- `react-scripts` (CRA) deprecated (siehe S-3).
- Insgesamt 14 Fundstellen für `on_event`/`declarative_base`/`class Config`/`.dict()`.

### M-7 Fehlerbehandlung & Logging — **Mittel**
- 289× `except Exception` und 2× nacktes `except:` im Backend; viele Fehler werden geloggt und mit Default-Werten weitergemacht → stille Datenfehler schwer auffindbar.
- 29× `print()` im Backend (z. B. `main.py` beim DB-Fehler) statt Logger.
- Gemischte Sprachen in Logs/Kommentaren (Deutsch/Englisch).
- **Empfehlung:** Spezifische Exceptions fangen, `logger.exception` nutzen, strukturiertes Logging (JSON), einheitliche Sprache.

### M-8 Konfiguration & Startverhalten — **Mittel**
- DB-Verbindung, `create_all` und Default-Portfolio-Bootstrap laufen als Seiteneffekt beim **Import** von `main.py`; Fehler werden nur per `print` gemeldet, die App startet trotzdem „halb“.
- APScheduler läuft im Webprozess: bei mehreren Uvicorn-Workern läuft der Alert-Job mehrfach parallel.
- Hartkodierte Pfade (`frontend_build_path = "frontend/build"`) → funktioniert nur, wenn aus dem Repo-Root gestartet.
- Liste der No-Cache-Pfade in `NoCacheMiddleware` ist manuell gepflegt (`/settings` fehlt bereits).
- **Empfehlung:** Startup-Logik in `lifespan`; Scheduler als eigener Prozess oder mit Lock; Pfade relativ zu `__file__`; API unter gemeinsamem Präfix (`/api/v1`) bündeln — das vereinfacht Middleware, Proxy (`setupProxy.js` schreibt `/api` derzeit weg) und Versionierung.

### M-9 Repository-Hygiene & Dokumentation — **Niedrig–Mittel**
- 32 Markdown-Dateien, davon mehrere Audit-/Status-Dokumente mit überlappendem Inhalt (`docs/code_reviews/…`, `HELPER_CONSOLIDATION_SUMMARY.md`); Gefahr veralteter Doku (z. B. Status „Frontend Tests ⭐“ vs. tatsächlich defekte Backend-Tests).
- Keine `LICENSE`-Datei, keine `CONTRIBUTING.md`, kein Changelog/Versionierung (API-Version fest `1.0.0`).
- Keine Containerisierung (`Dockerfile`/`docker-compose.yml`) für Postgres + App → aufwändiges Onboarding.
- Commit-Messages teilweise unspezifisch („next commit“, „some documentation“, doppelte Messages).
- `scripts/update_index_weights.ps1` nur für Windows, `tests/run_tests.bat` und `.sh` parallel gepflegt.
- Große Sample-Daten (`data/sample_data/sample_chart_data.json`, 4.300 Zeilen) im Repo.

---

## 4. Priorisierter Maßnahmenplan

### Sofort (≤ 1 Tag)
1. `python-multipart` in `requirements.txt` aufnehmen (M-1).
2. FastAPI/Starlette, `requests`, `python-dotenv` aktualisieren (S-2).
3. CORS auf konkrete Origins beschränken, `allow_credentials=False` (S-4).
4. Server explizit an `127.0.0.1` binden, Warnhinweis im README (S-1).
5. `detail=str(e)` durch generische Meldungen + globalen Exception-Handler ersetzen (S-5).
6. `.env.example` wiederherstellen (S-6).

### Kurzfristig (1–2 Wochen)
7. API-Key-Auth als globale Dependency, Admin-Router zusätzlich absichern (S-1).
8. Input-Validierung: Enums für `period`/`interval`/`method`, Max-Längen, `le=` für Limits, Upload-Limit (S-7).
9. CI-Pipeline (Lint, Tests mit Postgres, `pip-audit`, `npm audit`), Dependabot (M-2).
10. Defekte Tests reparieren, yfinance mocken, Test-Abhängigkeiten deklarieren (M-3).
11. Lockfile für Python einführen, alle Versionen pinnen (S-2).

### Mittelfristig (1–3 Monate)
12. Alembic sauber einführen, `create_all` entfernen (M-4).
13. Frontend von CRA auf Vite migrieren (S-3, M-6).
14. `routes/stocks.py` und `calculated_metrics_service.py` zerlegen; Komplexität der F-Funktionen reduzieren (M-5).
15. Deprecations beheben (`lifespan`, SQLAlchemy 2.0, Pydantic `ConfigDict`, `datetime.now(timezone.utc)`) (M-6).
16. Begrenzter TTL-Cache, Rate-Limiting, Langläufer als Background-Jobs (S-7).
17. Docker-Compose für reproduzierbares Setup, Security-Header, Docs in Prod deaktivierbar (S-8, M-9).

### Langfristig
18. Benutzerverwaltung mit Mandantentrennung (Watchlists, Portfolios, Settings pro User).
19. Scheduler aus dem Webprozess herauslösen (M-8).
20. Doku konsolidieren, Lizenz, Changelog, API-Versionierung (`/api/v1`).

---

## 5. Anhang: Rohdaten

**pip-audit** (`requirements.txt`, `--no-deps`): 28 Findings in fastapi, starlette, anyio, requests, python-dotenv, soupsieve.

**npm audit** (`frontend/package-lock.json`): `{critical: 3, high: 36, moderate: 13, low: 11, total: 63}`.

**Testlauf** (`pytest tests`, SQLite, ohne Netz, mit nachinstalliertem `python-multipart` und `httpx<0.28`): 58 passed, 32 failed, 15 errors. Ohne `python-multipart` bricht bereits die Collection ab.

**Komplexität** (`radon cc backend`): 537 Blöcke, Durchschnitt B (6,2); 9 Funktionen mit Rang F, 10 mit Rang E.

**Weitere Kennzahlen:** 91 API-Endpunkte (41 schreibend), 0 mit Authentifizierung; 289× `except Exception`; 55× `datetime.utcnow()`; 29× `print()` im Backend; 4 Frontend-Testdateien.
