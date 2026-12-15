# Rest- & Härtungs-Refactoring (Stand 15.12.2026): Offene Punkte aus Prio 1–4 & Restarbeiten

Dieser Implementierungsplan bündelt alle offenen Befunde, teilumgesetzten Anforderungen und neu identifizierten Laufzeitfehler aus der Prüfung der bisherigen Implementierungspläne (`prio_1` bis `prio_4` sowie `2026-12-12_remaining_refactoring.md`) gegen die aktuelle Codebasis. Bewusst nicht enthalten sind Themen, die bereits im [Feature-Backlog](../feature_backlog.md) geführt werden (insbesondere die verbliebene `response_model`-Abdeckung, die weitere Zerlegung von `SeasonalityTab.js` sowie das Git-Tracking von `alembic/versions/`).

## User Review & Critical Decisions

> [!IMPORTANT] Die folgenden Festlegungen grenzen den Umfang auf konkrete Betriebs-, Sicherheits- und Konsistenzlücken ab, ohne bestehende API-Verträge zu brechen.

* **Rate-Limiting wirklich aktivieren:** Alle 28 mit `@limiter.limit(settings.rate_limit_market_data)` versehenen Routen sind durch eine falsche Dekorator-Reihenfolge (`@limiter.limit` über `@router.*`) aktuell wirkungslos. Die Dekoratoren werden gedreht und mit echten HTTP-`429`-Tests abgesichert.
* **Vite-Produktionsauslieferung reparieren:** FastAPI mountet derzeit `/static`, während der Vite-Build seine Bundles unter `frontend/build/assets/` ablegt. Der FastAPI-Static-Mount wird auf `/assets` (samt Root-Dateien wie `favicon.ico`) umgestellt.
* **Fail-Closed-Produktionskonfiguration & Startskript:** `ENVIRONMENT=production` darf nicht stillschweigend auf den Standardwert `postgres:postgres` zurückfallen, und `./start.sh --prod` muss tatsächlich ohne `--reload` starten.
* **`response_model`-Abdeckung im Backlog belassen:** Verbliebene untypisierte Endpunkte (`indices`-Analysen, `market_data`-Hilfsrouten und komplexe Chart-/Metrik-Payloads) verbleiben im [Feature-Backlog](../feature_backlog.md#api--und-repository-weiterentwicklung) und sind nicht Teil dieses Plans.

---

## 1. Overview & Core Concept

* **Was wird erreicht:**
  * Route-spezifische Rate-Limits (`20/minute` für externe/teure Marktdaten- und Bulk-Endpunkte) greifen im HTTP-Request-Pfad tatsächlich.
  * Der Produktions-Build aus `frontend/build` läuft wieder direkt über FastAPI (`GET /` + `/assets/...`), und `./start.sh --prod` startet sauber ohne Reload.
  * Konfigurierte Eingabe- und Größenlimits (`max_bulk_identifiers`, `max_csv_upload_bytes`, `max_csv_rows`, `max_pagination_limit`, `max_search_results`) sind vollständig verdrahtet statt nur als ungenutzte `Settings`-Felder zu existieren.
  * Verbleibende `str(e)`/`str(exc)`-Fehlerleaks in `main.py`, Provider-Exception-Handlern und Service-Fehlerpfaden geben keine internen Details mehr an Clients zurück.
  * Verbliebene `window.alert()`-Aufrufe (`StockModal.js`, `WatchlistSection.js`), unnötiges Toast-Prop-Drilling sowie kleinere Konfigurationsabweichungen (`ruff.toml`, `.env.example`) werden bereinigt.
* **Kernnutzen:** Schließt genau die Lücken, durch die bereits vorgesehene Schutzmaßnahmen (Rate-Limiting, Produktions-DB-Schutz, Eingabelimits, Produktions-Static-Serving) im Ernstfall nicht gegriffen hätten.

---

## 2. Scope & Quality Standards

### Im Umfang

1. Korrektur der `slowapi`-Dekorator-Reihenfolge auf allen 28 rate-limitierten FastAPI-Endpunkten + echte `429`-Tests.
2. Korrektur des Vite-Asset-Servings in `backend/app/main.py` und des `--prod`-Schalters in `start.sh`.
3. Fail-Closed-Validierung von `DATABASE_URL` bei `ENVIRONMENT=production` in `backend/app/config.py`.
4. Vollständige Durchsetzung der Eingabelimits (`bulk-add`, `admin/assets/reload-selected`, CSV-Streaming-Limit + `max_csv_rows`, Pagination- & Such-Limits, `max_refresh_period_days`).
5. Schließung der verbliebenen `str(e)`/`str(exc)`-Leaks in `/scheduler/status`, `backend/app/core/exceptions.py` und Service-Fehlerpfaden.
6. Ablösung verbliebener `alert()`-Aufrufe und `showToast`/`onShowToast`-Prop-Ketten im Frontend auf `UIContext`.
7. Ausrichtung von `ruff.toml` auf Python `3.14` und Ergänzung der Vite-Dev-Origins in `.env.example`.

### Abnahmekriterien

* Mindestens ein echter HTTP-Rate-Limit-Test bestätigt, dass nach 20 Anfragen an einen mit `rate_limit_market_data` geschützten Endpunkt HTTP `429` mit `request_id` zurückgegeben wird.
* Nach `npm run build` liefert FastAPI (`GET /` und die referenzierten `/assets/*.js` / `/assets/*.css`) HTTP `200` aus.
* `Settings(_env_file=None, environment="production")` ohne explizite `DATABASE_URL` schlägt kontrolliert fehl.
* `./start.sh --prod` startet `uvicorn` ohne `--reload`.
* Überlange Bulk-Listen (`> max_bulk_identifiers`), zu große/zeilenreiche CSV-Uploads (`> max_csv_upload_bytes` vor Volleinlesen bzw. `> max_csv_rows`) und übermäßige `limit`/`page_size`-Werte werden mit `4xx` abgewiesen.
* Keine `{"error": str(e)}`- oder rohen `str(exc)`-Ausgaben gelangen über `/scheduler/status`, CSV-Import, Admin-Reload oder Provider-Fehler an HTTP-Clients.
* In `frontend/src` (außer Tests) existieren keine `alert(...)`-Aufrufe mehr; Backend- und Frontend-Tests sowie Lint und Build sind grün.

---

## 3. Key Product Decisions & Trade-Offs

* **Entscheidung 1: `slowapi`-Dekoratoren einheitlich unter `@router.<method>` statt globalem Refactoring auf `Depends`**
  * *Gewählter Ansatz:* Auf allen 28 betroffenen Endpunkten wird `@limiter.limit(...)` unterhalb von `@router.<method>(...)` platziert; gleichzeitig wird `Request` bei jedem betroffenen Endpoint explizit als Parameter geprüft.
  * *Warum:* Minimale, sichere Korrektur im bestehenden `slowapi`-Setup, die die Funktion direkt im FastAPI-Router-Endpoint registriert.
  * *Verworfene Alternative:* Eigenständiges `Depends`-basiertes Rate-Limiting würde unnötig Logik aus `slowapi` duplizieren.

* **Entscheidung 2: Fail-Closed-Prüfung über `model_fields_set` und Default-Erkennung in `Settings`**
  * *Gewählter Ansatz:* In `Settings.validate_database_url_production` schlägt `environment="production"` fehl, wenn `database_url` leer ist **oder** weder explizit über Env/`.env` gesetzt wurde (`"database_url" not in self.model_fields_set`) noch vom unsicheren Beispiel-Default abweicht.
  * *Warum:* Verhindert zuverlässig den Start mit dem bekannten `postgres:postgres`-Passwort, ohne lokale Entwicklung mit Default-Werten zu beeinträchtigen.

* **Entscheidung 3: Generische Client-Fehlermeldungen bei gleichzeitiger Beibehaltung fachlicher `4xx`-Hinweise**
  * *Gewählter Ansatz:* Unerwartete Exceptions in Services/Handlern werden intern mit `logger.exception` (inkl. `request_id`-Kontext) geloggt und liefern nach außen feste Domain-/Standardmeldungen. Fachliche `404`/`409`/`400`-Validierungsmeldungen (z. B. ungültiger Ticker oder doppelter Watchlist-Eintrag) bleiben verständlich erhalten.
  * *Warum:* Verhindert das Durchsickern von SQL-/Stack-/Dateipfad-Details, ohne UX-Fehlermeldungen bei normalen Eingabefehlern unbrauchbar zu machen.

---

## 4. Technical Architecture & Umsetzungsphasen

### Zielzustand der offenen Korrekturen

```text
Client Request
  -> SlowAPIMiddleware (sieht Endpoint-Limit, weil @router.* über @limiter.limit steht)
  -> Pydantic / Query- & Body-Bounds (max_bulk_identifiers, max_pagination_limit, max_search_results)
  -> Streaming-Upload-Limit (<= max_csv_upload_bytes vor Volleinlesen, <= max_csv_rows)
  -> Router / Service (loggt Exception intern, liefert generische Client-Fehler ohne str(exc))
  -> Static Mount (/assets -> frontend/build/assets für Vite-Production-Bundles)
```

### Umsetzungsphasen

1. **Phase 1 – Kritische Laufzeit- und Betriebsblocker**
   * **Rate-Limits drehen:** In `backend/app/routes/admin.py`, `backend/app/routes/indices.py`, `backend/app/routes/screener.py`, `backend/app/routes/stock_data.py`, `backend/app/routes/stocks_subrouters/fundamentals_peers.py`, `backend/app/routes/stocks_subrouters/market_data.py` und `backend/app/routes/stocks_subrouters/watchlist_ops.py` jeweils `@router.*(...)` über `@limiter.limit(...)` verschieben und sicherstellen, dass `request: Request` in der Signatur vorhanden ist.
   * **Vite-Static-Mount in `backend/app/main.py`:** `frontend_build_path + "/assets"` auf `/assets` mounten (und `favicon.ico` bzw. `/static` nur falls vorhanden kompatibel bedienen), damit `frontend/build/index.html` unter FastAPI vollständig lädt.
   * **`start.sh` korrigieren:** Argument-Parsing für `--dev`/`dev` und `--prod`/`prod` vereinheitlichen, sodass `--prod` `uvicorn` ohne `--reload` startet.
   * **Produktions-DB-Check in `backend/app/config.py`:** `validate_database_url_production` so verschärfen, dass im Produktionsmodus weder ein ungesetztes `DATABASE_URL` noch der Beispiel-Default `postgresql://postgres:postgres@...` akzeptiert wird.

2. **Phase 2 – Eingabelimits & Fehler-Leaks schließen**
   * **Bulk- & Admin-Limits:** `settings.max_bulk_identifiers` in `backend/app/services/stock_bulk_service.py` (`bulk_add`), `backend/app/schemas_pkg/stocks.py` (`BulkStockAddRequest`) und `backend/app/routes/admin.py` (`reload_selected_admin_assets`) erzwingen.
   * **CSV-Limits (`indices.py` & `index_constituent_service.py`):** Upload in `import_constituents_from_csv` chunk-weise bis maximal `settings.max_csv_upload_bytes + 1` Bytes lesen (Abbruch mit `413`, bevor größere Dateien komplett in den RAM geladen werden) und Zeilenzahl in `IndexConstituentService.import_constituents_from_csv` gegen `settings.max_csv_rows` prüfen (`400`/`413`).
   * **Pagination-, Such- & Refresh-Limits:** `skip >= 0` und `limit` (`1..settings.max_pagination_limit`) bzw. `1..settings.max_search_results` in `crud_read.py` (`get_stocks`, `search_stocks_in_database`), `screener.py` (`page >= 1`, `1 <= page_size <= settings.max_pagination_limit`), `indices.py` (`get_index_price_history`, `get_index_top_flops`) und `market_data.py` (`get_stock_price_history`) ergänzen.
   * **Fehler-Leaks schließen:**
     * `backend/app/main.py` (`/scheduler/status`): Exception intern loggen und generische Fehlerantwort (oder `500`) statt `{"error": str(e)}` senden.
     * `backend/app/core/exceptions.py`: In den 4 Provider-Exception-Handlern (`provider_unavailable_handler`, `provider_timeout_handler`, `provider_rate_limit_handler`, `unsupported_capability_handler`) feste, sichere Standardtexte senden und `str(exc)` nur loggen.
     * Service-/Route-Pfade (`index_constituent_service.py`, `historical_price_service.py`, `asset_price_service.py`, `fundamental_data_service.py`, `index_weight_calculator.py`, `stock_service.py`, `alerts/service.py`, `admin.py`, `indices.py`, `watchlist_ops.py`): Interne Exception-Texte (`str(e)`) nicht mehr im `error`-Feld oder `HTTPException.detail` nach außen durchreichen.

3. **Phase 3 – Frontend-Bereinigung & Konfigurations-Feinschliff**
   * **Browser-Alerts entfernen:** Alle 7 `alert(...)`-Aufrufe in `frontend/src/components/StockModal.js` sowie den `alert(...)`-Fallback in `frontend/src/components/WatchlistSection.js` durch `useUI().showToast` ersetzen.
   * **Toast-Prop-Drilling abbauen:** `showToast`/`onShowToast`-Props in `App.js`, `AppSidebar.js`, `WatchlistSection.js`, `StocksSection.js`, `StockTable.js`, `StockDetailPage.js`, `EditObservationsModal.js`, `StockModal.js`, `StockChart.js`, `AlertsView.js`, `PortfolioView.js`, `AdminView.jsx` und `InvestmentCheckView.js` direkt auf `useUI()` konsolidieren (inkl. Anpassung betroffener Komponententests).
   * **Config-Abgleich:** In `ruff.toml` `target-version = "py314"` setzen und in `.env.example` `CORS_ORIGINS` um `http://localhost:5173,http://127.0.0.1:5173` ergänzen.

---

## 5. Verification Plan

* **Backend Unit- & Hardening-Tests:**
  ```powershell
  .\.venv\Scripts\python.exe -m ruff check backend tests/api tests/unit
  .\.venv\Scripts\python.exe -m pytest tests/unit
  ```
  *Neue/erweiterte Testfälle:*
  * Echter HTTP-Burst-Test (> 20 Requests) auf mindestens einen `rate_limit_market_data`-Endpunkt (erwartet `429` + `request_id`).
  * `Settings(_env_file=None, environment="production")` ohne `DATABASE_URL` und mit `postgres:postgres`-Default (erwartet `ValidationError`).
  * FastAPI-Serving von `frontend/build` (`GET /` und `GET /assets/...`).
  * Bulk-, CSV-Byte-/Zeilen- und Pagination-/Search-Grenzwerte (`4xx`).
  * Keine `str(e)`-Leaks in `/scheduler/status`, CSV-Import-Fehlern und Provider-Handlern.
* **Shell-Smoke-Check:** Prüfung der `start.sh`-Argument-Logik (`--prod` vs. `prod` vs. `--dev`).
* **Frontend Lint, Tests & Build:**
  ```powershell
  Set-Location frontend
  npm run lint
  npm test
  npm run build
  ```
  *Erwartung:* Keine `alert(...)`-Reste in Produktivkomponenten, alle Vitest-Suites inkl. angepasster Modal-/Watchlist-Tests grün, Build erfolgreich.
