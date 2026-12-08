# Priorität-1-Refactoring (FastAPI-Original): Code-Duplikate, Test-Konsistenz & Altlasten-Bereinigung

Dieser Implementierungsplan setzt Priorität 1 des überarbeiteten [CODE_REVIEW_2026-12-02_Gemini_Hydrogen.md](file:///d:/Programmieren/Projekte/Produktiv/Web%20Development/Stock-Watchlist/docs/code_reviews/CODE_REVIEW_2026-12-02_Gemini_Hydrogen.md) für das produktive **FastAPI-/SQLAlchemy-/PostgreSQL-Backend** um. Er ersetzt inhaltlich den älteren Express-bezogenen Entwurf (`implementation_plan_CODE_REVIEW_2026-12-02_prio_1_refactoring.md`), der als historisches Dokument erhalten bleibt.

## User Review & Critical Decisions

> [!IMPORTANT] Die folgenden im Dialog geklärten Entscheidungen steuern die Umsetzung und grenzen den Umfang verbindlich ab.

* **Dateiverwaltung (bestätigt):** Es wird ein neuer Plan für das FastAPI-Backend erstellt; das bestehende Express-Plandokument bleibt unverändert erhalten.
* **Zielort der Normalisierungslogik (bestätigt):** Die dreifach duplizierte `ExtendedStockData`-Normalisierung (`_to_int_safe`, `_to_float_safe`, Short-Interest-Merging, Volume-Key-Normalisierung und `schemas.ExtendedStockData`-Mapping) aus `backend/app/routes/stocks.py` wird zentral nach `backend/app/services/stock_service.py` ausgelagert.
* **Erweiterter Bereinigungsumfang (bestätigt):** Neben den explizit in Priorität 1 genannten Punkten (`stocks.py`-Duplikate & `test_screener_query_builder.py`) umfasst der Plan **alle** im aktuellen Ist-Stand identifizierten Test-Abweichungen und Logging-Altlasten:
  1. Alle **9 fehlgeschlagenen Unit-Tests** (`test_screener_query_builder.py`, `test_volume_profile_unit.py::test_invalid_stock_id`, `test_fundamentals_and_peers.py::test_peers_endpoint_structure`),
  2. Behebung der `PytestReturnNotNoneWarning`s in `tests/test_utils_consolidation.py` und `tests/test_refactoring_dependencies.py`,
  3. Umstellung der `print()`-Ausgaben in `backend/app/main.py` auf `logger.warning()`.
* **Frontend-Status (verifiziert, kein akuter Prio-1-Handlungsbedarf):** Eine aktuelle Prüfung von `frontend/src` bestätigt, dass die 10 im Review vom 02.12. erwähnten Watchlist-Tabellen-Module bereits vollständig in `StockTable.js` integriert sind und weder `console.log`-Reste noch unreferenzierte `.js`/`.jsx`-Dateien vorliegen.

---

## 1. Overview & Core Concept

* **Was wird erreicht:**
  * Die drei fast identischen ~55-Zeilen-Blöcke zum Aufbau von `schemas.ExtendedStockData` in `backend/app/routes/stocks.py` werden durch eine einzige, getestete Mapping-Funktion in `backend/app/services/stock_service.py` ersetzt – inklusive Bereinigung subtiler Abweichungen bei `sharesShortPriorMonth` und `averageVolume10Days`-Key-Varianten.
  * Die Offline-Test-Suite unter `tests/` läuft ohne veraltete Signatur- oder Ausnahme-Fehler (`9 failed` → `0 failed`) und ohne `PytestReturnNotNoneWarning`s.
  * `backend/app/main.py` loggt DB-Verbindungswarnungen beim Start konsistent über das konfigurierte Python-`logging`-System statt über `print()`.
* **Zielgruppe:** Entwicklerinnen und Entwickler (einzige „Source of Truth“ für `ExtendedStockData`-Normalisierung, verlässliche CI-/Test-Signale ohne falsche Fehlalarme) sowie Nutzerinnen und Nutzer (konsistente API-Antworten über `/extended-data`, `/detailed` und `/with-calculated-metrics`).
* **Kernnutzen:** Hoher Wartbarkeits- und Qualitätsgewinn bei minimalem Regressionsrisiko, ohne API-Verträge für das Frontend zu brechen.

---

## 2. Scope & Quality Standards

* **Abgedeckte Module & Tests:**
  * **Backend-Mapping:** `backend/app/services/stock_service.py` (neue pure/stateless Hilfsfunktionen) + `backend/app/routes/stocks.py` (Entfernung der 3 Inline-Kopien in `get_stock_extended_data`, `get_stock_detailed` und `get_stock_with_calculated_metrics`).
  * **Bootstrap-Logging:** `backend/app/main.py` (Z. 37–39: `print(...)` → `logger.warning(...)`).
  * **Test-Suite:**
    * `tests/test_screener_query_builder.py` (7 Tests auf 4-Tupel-Rückgabe `(cte_sql, where_with_joins, params, flags)` aktualisieren + Testfall für `include_technical=True` ergänzen).
    * `tests/unit_tests/test_volume_profile_unit.py` (`test_invalid_stock_id` auf `HTTPException` mit `status_code == 404` angleichen).
    * `tests/unit_tests/test_fundamentals_and_peers.py` (`test_peers_endpoint_structure` an das aktuelle `/stocks/{stock_id}/peers`-Schema ohne Pflichtfeld `used_mock` angleichen).
    * `tests/test_utils_consolidation.py` & `tests/test_refactoring_dependencies.py` (sauberes `assert`-Verhalten ohne `return bool` für `pytest`, bei Beibehaltung der direkten CLI-Ausführbarkeit über `if __name__ == "__main__":`).
    * Neue gezielte Unit-Tests für die ausgelagerte `ExtendedStockData`-Normalisierung in `stock_service.py`.
* **Qualitäts- & Verifikationskriterien:**
  * Keine Änderung an bestehenden HTTP-Routenpfaden oder Pydantic-Response-Modellen.
  * Alle bestehenden plus neuen Unit-Tests laufen mit `0 failed` und ohne `PytestReturnNotNoneWarning`.
  * Frontend-Build (`npm run build`) bleibt unberührt grün, da keine Frontend-Verträge verändert werden.

---

## 3. Key Product Decisions & Trade-Offs

* **Entscheidung 1: Platzierung der `ExtendedStockData`-Normalisierung in `backend/app/services/stock_service.py`**
  * *Gewählter Ansatz:* Aufnahme von `coerce_int_safe`, `coerce_float_safe` und `build_extended_stock_data(extended_data: Optional[Dict[str, Any]]) -> Optional[schemas.ExtendedStockData]` als zentrale Modul-Funktionen in `backend/app/services/stock_service.py` (analog zur dort bereits vorhandenen Top-Level-Hilfsfunktion `get_watchlist_entry_timestamp`).
  * *Warum:* Hält Stock-Domain-Mapping bei der bestehenden Stock-Service-Domäne, benötigt keine neuen Paket-Imports in `utils/` und lässt sich direkt per `Unit-Test` ohne DB-Session testen.
  * *Verworfene Alternative:* Ein separates Datei-Modul unter `backend/app/utils/` hätte für eine einzige Domain-Mapping-Funktion unnötige Fragmentierung erzeugt; ein privater Helper in `routes/stocks.py` hätte weiterhin Domain-Transformationslogik im HTTP-Layer belassen.

* **Entscheidung 2: Vereinheitlichung der drei leicht auseinander gelaufenen Mapping-Varianten als Obermenge**
  * *Gewählter Ansatz:* Der zentrale Mapper übernimmt die vollständigste Key-Abdeckung aus allen drei Stellen in `stocks.py`:
    * `sharesShort` mit Fallback auf `sharesShortPriorMonth` (wie bisher in `get_stock_detailed` und `get_stock_with_calculated_metrics`, nun auch in `get_stock_extended_data`),
    * `shortPercent` / `shortPercentOfFloat` / `shortPercentFloat`,
    * alle Varianten von `average_volume` (`averageVolume`, `average_volume`) und `average_volume_10days` (`averageVolume10days`, `averageVolume10Days`, `ten_day_average_volume`).
  * *Warum:* Vermeidet subtile Feldunterschiede zwischen `/extended-data`, `/detailed` und `/with-calculated-metrics` und behebt inkonsistente Schreibweisen (`10days` vs. `10Days`).
  * *Verworfene Alternative:* Drei Modus-Flags im Mapper hätten die historische Inkonsistenz konserviert.

* **Entscheidung 3: Anpassung der veralteten Tests an den produktiven Code statt Rückbau der Produktiv-APIs**
  * *Gewählter Ansatz:*
    * `test_screener_query_builder.py` übernimmt die aktuelle 4-Tupel-Signatur von `build_query_parts` (inkl. `flags`).
    * `test_volume_profile_unit.py::test_invalid_stock_id` prüft auf `HTTPException` (`exc_info.value.status_code == 404`), passend zur zentralen `StockQueryService.get_stock_id_or_404`-Vereinheitlichung.
    * `test_fundamentals_and_peers.py::test_peers_endpoint_structure` prüft die aktuellen Pflichtfelder (`stock_id`, `ticker`, `peers` sowie bei gesetztem Sektor/Industrie `by` und `metric`) und behandelt `used_mock` optional (`if "used_mock" in body: assert isinstance(body["used_mock"], bool)`).
  * *Warum:* Die Produktiv-Implementierungen (4-Tupel für bedingte Joins, einheitliche 404-Fehler via `StockQueryService`, reale Peers ohne Mock-Zwang) sind bewusst weiterentwickelt worden und im Frontend so angebunden.
  * *Verworfene Alternative:* `StockQueryService` wieder auf `ValueError` zurückzubauen oder künstliche `used_mock`-Pflichtfelder im Backend nachzurüsten würde gewollte Verbesserungen rückgängig machen.

* **Entscheidung 4: Dual-Mode-Kompatibilität in Konsolidierungs-Skripten wahren**
  * *Gewählter Ansatz:* In `tests/test_utils_consolidation.py` und `tests/test_refactoring_dependencies.py` geben `test_*`-Funktionen `None` zurück und signalisieren Fehler ausschließlich per `assert`. Die `main()`/`__main__`-Einstiegspunkte fangen `AssertionError` / Fehler für den CLI-Exit-Code ab.
  * *Warum:* Beseitigt alle 5 `PytestReturnNotNoneWarning`s sauber, ohne bestehende manuelle Aufrufe (`python tests/test_utils_consolidation.py`) zu brechen.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Ziel-Datenfluss der `ExtendedStockData`-Normalisierung

```
┌───────────────────────────────────────────────────────────────────────────┐
│                   backend/app/routes/stocks.py                            │
│                                                                           │
│  • GET /{stock_id}/extended-data          (Z. 1560)                       │
│  • GET /{stock_id}/detailed               (Z. 1681)                       │
│  • GET /{stock_id}/with-calculated-metrics (Z. 1903)                      │
└───────────────────────────────┬───────────────────────────────────────────┘
                                │ rohes extended_data (dict | None)
                                ▼
┌───────────────────────────────────────────────────────────────────────────┐
│              backend/app/services/stock_service.py                        │
│                                                                           │
│  build_extended_stock_data(extended_data: Optional[Dict[str, Any]])       │
│   ├─ coerce_int_safe(val) / coerce_float_safe(val)                        │
│   ├─ Short-Interest-Merging -> risk_metrics (short_interest/ratio/percent)│
│   ├─ Volume-Key-Normalisierung -> schemas.VolumeData                      │
│   └─ Rückgabe: schemas.ExtendedStockData | None                           │
└───────────────────────────────────────────────────────────────────────────┘
```

### Detaillierter Umsetzungsfahrplan

1. **Schritt 1 – Zentrale Helper in `backend/app/services/stock_service.py` anlegen**
   * `coerce_int_safe(value: Any) -> Optional[int]` und `coerce_float_safe(value: Any) -> Optional[float]` ergänzen (sichere Konvertierung inkl. Behandlung von `None`, Leerstrings und `NaN`/`inf` via `math.isfinite` bzw. `try/except`).
   * `build_extended_stock_data(extended_data: Optional[Dict[str, Any]]) -> Optional[schemas.ExtendedStockData]` implementieren:
     * Gibt `None` zurück, wenn `not extended_data`.
     * Normalisiert `risk_metrics` (flache Keys `sharesShort` / `sharesShortPriorMonth`, `shortRatio`, `shortPercent` / `shortPercentOfFloat` / `shortPercentFloat` via `setdefault`).
     * Normalisiert `volume_data` (verschachtelte und Top-Level-Keys für `volume`, `average_volume`, `average_volume_10days`).
     * Befüllt `book_value`, `enterprise_value`, `website`, `ir_website` und `fiscal_year_data` identisch zu den bestehenden Endpunkten und liefert `schemas.ExtendedStockData`.

2. **Schritt 2 – Duplikate in `backend/app/routes/stocks.py` ablösen**
   * `build_extended_stock_data` aus `backend.app.services.stock_service` importieren.
   * Die drei duplizierten Blöcke in `get_stock_extended_data` (Z. 1620–1678), `get_stock_detailed` (Z. 1798–1854) und `get_stock_with_calculated_metrics` (Z. 2034–2090) jeweils durch `build_extended_stock_data(extended_data)` ersetzen (Hinweis: Bei `get_stock_extended_data` bei Bedarf leeres `extended_data` über `build_extended_stock_data(extended_data or {})` abfangen, falls ein leeres Objekt erwartet wird).

3. **Schritt 3 – Start-Logging in `backend/app/main.py` bereinigen**
   * In `backend/app/main.py:37–39` die beiden `print(...)`-Aufrufe im DB-Verbindungs-`except`-Block auf `logger.warning(...)` umstellen.

4. **Schritt 4 – Veraltete Backend-Tests & Pytest-Warnungen reparieren**
   * `tests/test_screener_query_builder.py`: Alle 7 `build_query_parts(...)`-Aufrufe auf 4-Tupel-Entpackung `(cte_sql, where_with_joins, params, flags)` umstellen, `flags`-Assertions ergänzen und einen neuen Test für `include_technical=True` (RSI/Stoch-Sortierung) hinzufügen.
   * `tests/unit_tests/test_volume_profile_unit.py`: `test_invalid_stock_id` auf `pytest.raises(HTTPException)` mit `exc_info.value.status_code == 404` aktualisieren.
   * `tests/unit_tests/test_fundamentals_and_peers.py`: `test_peers_endpoint_structure` so anpassen, dass ein leerer Peer-Fall (`if not body["peers"]:`) sauber toleriert wird und `used_mock` optional geprüft wird statt Pflichtfeld zu sein.
   * `tests/test_utils_consolidation.py` & `tests/test_refactoring_dependencies.py`: `return True`/`return False` aus den `test_*`-Funktionen entfernen und durch `assert` ersetzen; `main()` / `__main__` entsprechend über `try ... except AssertionError` sauber erhalten.
   * Neue Unit-Tests (z. B. `tests/unit_tests/test_stock_extended_data_mapper.py`) für `coerce_int_safe`, `coerce_float_safe` und `build_extended_stock_data` (inkl. `None`, verschachtelter vs. flacher `yfinance`-Keys und `sharesShortPriorMonth`) anlegen.

### Verifikationsplan

* **Backend Unit- & Konsolidierungstests:**
  ```powershell
  .\.venv\Scripts\pytest.exe tests\unit_tests tests\test_screener_query_builder.py tests\test_url_utils.py tests\test_analyst_formatting.py tests\test_utils_consolidation.py tests\test_refactoring_dependencies.py
  ```
  *Erwartung:* `0 failed`, alle Tests bestanden, keine `PytestReturnNotNoneWarning`s.
* **Standalone-Skript-Smoke-Check:**
  ```powershell
  .\.venv\Scripts\python.exe tests\test_utils_consolidation.py
  .\.venv\Scripts\python.exe tests\test_refactoring_dependencies.py
  ```
  *Erwartung:* Beide Exit-Code `0`.
* **FastAPI-Router-Check:** Startbarkeit der App prüfen (`python -c "from backend.app.main import app; print(len(app.routes))"`).
