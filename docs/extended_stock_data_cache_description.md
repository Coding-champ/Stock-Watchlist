# extended_stock_data_cache — Beschreibung und Verwendung

## Was liefert `SELECT * FROM extended_stock_data_cache`?

Die Tabelle ist ein **1:1-Cache zu `stocks`** (Unique-Constraint auf `stock_id`) und speichert erweiterte yfinance-Daten als JSON.

| Spalte | Inhalt |
|--------|--------|
| `extended_data` | Haupt-JSON von yfinance (Beta, Market Cap, P/E, Website, etc.) |
| `dividends_splits_data` | Historische Dividenden & Splits |
| `calendar_data` | Earnings-Kalender-Daten |
| `analyst_data` | Analysten-Empfehlungen & Schätzungen |
| `holders_data` | Institutionelle & Fonds-Halter |
| `cache_type` | Typ des gecachten Datensatzes (Default: `"extended"`) |
| `last_updated` | Zeitpunkt der letzten Aktualisierung |
| `expires_at` | Zeitpunkt, ab dem der Cache als abgelaufen gilt |
| `fetch_success` | Ob der letzte Fetch erfolgreich war |
| `error_message` | Fehlermeldung, falls der Fetch fehlgeschlagen ist |
| `created_at`, `updated_at` | Erstellungs- und Änderungszeitpunkt |

## Wo wird die Tabelle verwendet?

| Datei | Verwendung |
|-------|-----------|
| `backend/app/models/__init__.py` | SQLAlchemy Model-Definition (`ExtendedStockDataCache`) |
| `backend/app/services/persistent_cache_service.py` | **Haupt-Cache-Service** – liest/schreibt alle 5 JSON-Spalten, verwaltet Ablaufzeiten |
| `backend/app/utils/screener_query_builder.py` | Screener-Filter: Beta, Market Cap, P/E, Price/Sales, Earnings/Revenue Growth aus JSON |
| `backend/app/services/screener_service.py` | Screener-SELECT: extrahiert `e_beta`, `e_market_cap`, `e_pe_ratio`, etc. als Spalten |
| `backend/app/routes/stocks.py` | API: PE Ratio, IR-Website aus Cache (einzelne und batched Abfragen) |
| `backend/app/routes/watchlists.py` | API: PE Ratio aus Cache für Watchlist-Ansicht |
| `backend/app/scripts/backfill_stock_price_metadata.py` | Backfill: `exchange`/`currency` aus Cache in `stock_price_data` schreiben |
| `backend/app/migrations/20251005_refactor_stock_tables.py` | Migration: Deduplizierung von Cache-Einträgen bei Stock-Konsolidierung |
| `tests/unit/test_screener_query_builder.py` | Tests für Screener-Filter |

## Kann man Daten in andere Tabellen auslagern?

**Teilweise ja, aber der Cache sollte bleiben.**

| Daten | Bereits in anderer Tabelle? | Auslagern sinnvoll? |
|-------|---------------------------|---------------------|
| Dividenden & Splits | Ja → `stock_price_data.dividends`, `.stock_splits` | Nein, bereits normalisiert |
| Fundamentale Ratios (P/E, etc.) | Ja → `stock_fundamental_data` | Teilweise, aber Cache ist schneller für Screener |
| Analysten-Daten | Nein | Könnte eigene Tabelle `analyst_ratings` werden |
| Halter-Daten | Nein | Könnte eigene Tabelle `institutional_holders` werden |
| Earnings-Kalender | Nein | Könnte eigene Tabelle `earnings_calendar` werden |
| Rohe yfinance-Antworten | Nein | **Nein** – unstrukturiert, dient als Cache |

### Empfehlung

Die Tabelle **nicht auflösen**. Sie dient als:

1. **Rate-Limit-Schutz** gegen yfinance API-Calls
2. **Flexibler JSON-Speicher** für unstrukturierte Daten ohne Schema-Migrationen
3. **Screener-Beschleunigung** (ein JOIN statt vieler Einzelfetches)

Wenn du bestimmte Felder **sehr häufig** abfragst (z. B. P/E, Beta), könntest du **denormalisierte Spalten** in `stocks` oder `stock_fundamental_data` ergänzen – aber der JSON-Cache bleibt als Quelle und Fallback sinnvoll.
