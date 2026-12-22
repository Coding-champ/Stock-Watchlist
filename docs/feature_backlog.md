# Backlog

## Backend-Deprecation-Warnungen bereinigen

**Priorität: Mittel** – Der Changelog hält 68 bestandene Backend-Tests in CI und 99 bestandene Unit-Tests lokal fest (Stand 14.12.2026). Die Teststruktur wurde konsolidiert (`tests/unit_tests` in `tests/unit` überführt, manuelle Skripte nach `tools/debug/` ausgelagert, `psutil` deklariert). In einem früheren Lauf wurden außerdem Deprecation-Warnungen ausgegeben; diese sind überwiegend wiederholte Ausgaben derselben Warnungen, keine 231 verschiedenen Fehler.

- Projektcode modernisieren:
  - `datetime.utcnow()` auf zeitzonenbewusste UTC-Zeitwerte umstellen.
  - SQLAlchemy-Import von `declarative_base()` auf `sqlalchemy.orm` aktualisieren.
  - SQLAlchemy-2.0-Stil vollständig einführen: `select()` statt `db.query(...)` (175 Vorkommen), `Mapped[...]`/`mapped_column` statt `Column(...)` (167 Vorkommen), `DeclarativeBase` statt `declarative_base()`.
  - Klassenbasierte Pydantic-`Config` durch `ConfigDict` ersetzen.
- Abhängigkeiten prüfen und kompatibel aktualisieren bzw. Upstream-Lösungen abwarten:
  - Starlette-TestClient meldet die `httpx`-Integration als veraltet und empfiehlt `httpx2`.
  - `slowapi` nutzt `asyncio.iscoroutinefunction`, das laut Warnung in Python 3.16 entfernt wird.
  - Pandas/NumPy meldet eine veraltete generische Einheit für Zeitdeltas.
- Nach der Bereinigung die Backend-Tests unter Python 3.14 erneut ausführen und die Warnungen prüfen.

## Authentifizierung und Mandantentrennung

**Priorität: Hoch vor Netzwerkbetrieb** – Die Anwendung hat weiterhin keine Authentifizierung oder Benutzer-/Mandantenzuordnung. Admin-, Watchlist-, Portfolio- und Einstellungsendpunkte sind daher nicht für einen untrusted Netzwerkzugriff geeignet.

- Vor der Umsetzung das Betriebsmodell festlegen: lokale Einzelplatzanwendung oder Mehrbenutzerbetrieb.
- Für Mehrbenutzerbetrieb Benutzeridentität und Rollenmodell entwerfen und Watchlists, Portfolios, Einstellungen sowie Alerts einem Benutzer zuordnen.
- Admin-Endpunkte separat autorisieren und Migration bestehender globaler Daten definieren.
- **Sicherheitsbedingung:** Bis zur Umsetzung nicht öffentlich oder in einem nicht vertrauenswürdigen Netzwerk exponieren.

## Verteiltes Caching und Multi-Prozess-Betrieb

**Priorität: Niedrig / skalierungsabhängig** – Der In-Memory-Cache ist seit dem 14.12.2026 begrenzt (1.000 Einträge, LRU-Eviction, deterministische Ablaufentfernung) und Chart-Einträge lassen sich ticker-spezifisch invalidieren. Cache und Rate-Limiter bleiben jedoch prozesslokal. Redis oder ein anderer gemeinsamer Speicher ist erst nötig, wenn mehrere App-Worker/Instanzen oder ein entsprechender Lastbedarf vorgesehen sind.

- Bei Bedarf Redis-Adapter für Cache und Rate-Limits ergänzen.
- TTL, Invalidierung, Ausfallverhalten und Monitoring fachlich definieren.
- Scheduler als dedizierten Worker betreiben; keine mehrfachen Jobs durch mehrere Web-Worker. Bis dahin gilt: `ENABLE_SCHEDULER` ist standardmäßig deaktiviert und darf nur auf einem einzelnen Prozess aktiviert werden.

## Frontend- und Plattformmodernisierung

**Priorität: Niedrig**

- TypeScript schrittweise einführen (zunächst API-Verträge und Utils); im Prio-4-Plan wurde es bewusst zurückgestellt.
- CSS-Strategie über die bereits migrierten Bereiche hinaus konsolidieren; globale Styles und Inline-Styles schrittweise abbauen.
- Internationalisierung für derzeit fest im JSX hinterlegte Texte prüfen.
- Barrierefreiheit systematisch prüfen (Tastaturbedienung, Fokusführung, Labels und Statusmeldungen) und Frontend-Fehlergrenzen je Hauptansicht evaluieren.
- Doppelte Frontend-Konstanten wie Alert-Typen und Beobachtungsgründe sowie überlappende Formatierungs-Utils durch einen stabilen gemeinsamen Vertrag ersetzen.

## Frontend-Modularisierung und Datenabruf

**Priorität: Niedrig / nach Restplan** – Der Restplan beschränkt Frontend-Arbeit auf Lazy-Loading und die Earnings-Batch-Anbindung. Die folgenden Review-Reste bleiben ein eigenes Vorhaben.

- Verbliebene große UI-Module weiter zerlegen, statt nur per Route nachzuladen: insbesondere `StocksSection.js`, `SeasonalityTab.js`, `App.js`, `StockModal.js` (524 Zeilen, Formular- und Lade-Logik gemischt) und das globale `App.css`.
- Komponenten nicht weiter flach unter `frontend/src/components/` ansammeln; bestehende lose Dateien analog zu `alerts/`, `chart/` und `stock-detail/` in fachliche Unterordner überführen.
- Verbliebene Fetch-Muster vereinheitlichen: `useApi` mit imperativem `queryClient.fetchQuery` zugunsten deklarativer `useQuery`/`useApiQuery`-Hooks abbauen, sobald keine Aufrufer mehr davon abhängen.
- Sparkline-Batch-Endpunkt einführen (`POST /stocks/sparklines`, Muster `earnings-batch`): `useStockData` lädt je Aktie `/stocks/{id}/price-history` (~50 Requests bei 50 Aktien); ein Batch-Endpunkt reduziert dies auf einen Request (Maintenance-Review §3.2/§4 Prio 2 Nr. 7).
- `api/`-Modul je Ressource einführen (`api/stocks.js`, `api/alerts.js` u. a.): Endpunkt-Strings stehen derzeit in Hooks/Komponenten; der zentrale `apiJson`-Helper allein reicht für stabile Verträge nicht aus (Maintenance-Review §3.2).
- Chart-Indikatoren als Konfigurationsliste führen (`INDICATORS = [{ id, label, render, subchart }]`): Jeder neue Indikator braucht derzeit einen eigenen `showX`-State-Eintrag, Toggle und Render-Block in `StockChart.js`/`useChartReducer` (Maintenance-Review §3.3/§4 Prio 2 Nr. 11).

## API- und Repository-Weiterentwicklung

**Priorität: Niedrig / eigener Architekturentscheid** – Diese Punkte haben größere Kompatibilitäts- oder Betriebsfolgen.

- API-Versionierung (`/api/v1`) planen und Migration bestehender Clients/Legacy-Routen definieren.
- Docker/Compose für reproduzierbares lokales Setup und Postgres-Onboarding ergänzen.
- Lizenz- und Contributor-Dokumentation prüfen bzw. ergänzen.
- Vollständiges DB-Query-Profiling und Index-Tuning erst anhand realer Last- und `EXPLAIN ANALYZE`-Messungen durchführen.
- Verbliebene untypisierte API-Antworten (komplexe Chart-/Metrik-Payloads sowie die übrigen Endpunkte unter `indices` wie `correlation-matrix`, `statistics`, `top-flops`, `sector-breakdown`, `breadth*`, `load-prices`, `price-history` und unter `stocks` wie `fast-data`, `calendar`, `search`, `update-market-data`) schrittweise mit Response-Schemas versehen; stabile Basis-Endpunkte haben seit dem 15.12.2026 typisierte `response_model`s.
- Die vier als `deprecated` markierten `/stock-data`-Aliase (Price-History, Refresh-History, Fundamentals, Refresh-Fundamentals) nach Ablauf der Übergangsfrist entfernen; kanonisch sind die Endpunkte unter `/stocks/...` (siehe Routen-Inventar).
- `routes/indices.py` (810 Zeilen, 19 Endpunkte) zerlegen und Sektor-Aggregation aus dem Handler in `IndexService`/`StatisticsService` verschieben; `response_model` für die 16 offenen `indices`-Endpunkte ergänzen.

## Datenquellen-Performance-Messung

**Priorität: Mittel / messungsabhängig** – Der Market-Data-Orchestrator ist eingeführt, aber einige yfinance-Aufrufe nutzen weiterhin `info`. Das ist für Fundamentaldaten teils erforderlich und soll nicht pauschal ersetzt werden.

- Aufrufdauer und Häufigkeit für `info`-Pfade instrumentieren.
- Pro Datenfeld dokumentieren, ob `fast_info`, ein gespeicherter Wert oder `info` die passende Quelle ist.
- Nur nach Messung gezielte Fallbacks oder Abrufstrategien ändern.

## Integrationstests für Backend-API-Flows

**Priorität: Mittel** – Die bestehenden API-Tests decken einzelne Endpunkte isoliert ab. Es fehlen Integrationstests, die komplette Nutzerpfade über mehrere Endpunkte hinweg validieren und das Zusammenspiel von Router, Service und Datenbank prüfen.

- E2E-Flows: Watchlist erstellen → Stock hinzufügen → Marktdaten aktualisieren → Alert erstellen → Alert-Auslösung prüfen
- Screener + Datenbank: Filterkriterien in SQL, Paginierung, Sortierung, Beobachtungsgründe
- Earnings/Calendar mit gemocktem yfinance + echter DB: Normalisierung und Speicherung
- Scheduler + Alert-Service: Start/Stopp, periodische Prüfung, Auslöse-Markierung in DB
- CSV-Upload + Verarbeitung: Upload → Validierung → DB-Schreibung → Marktdaten-Verknüpfung, Fehlerhafte Dateien liefern 4xx
- Bulk-Import von Aktien: Mehrere Aktien gleichzeitig, Dubletterkennung
- Portfolio-Berechnung mit echten Preisdaten in der DB

## Datenbankmigrationen abschließen

**Priorität: Hoch** – Alembic ist eingerichtet (`alembic.ini`, `env.py` mit `settings.database_url` und `Base.metadata`), und `Base.metadata.create_all()` wurde beim App-Start entfernt. Die Baseline-Revision `0001_baseline` existiert jedoch nur lokal: `alembic/versions/` steht in `.gitignore` und ist nicht im Git versioniert. Ein frischer Clone hat daher keine Revisionen, und `alembic upgrade head` läuft ins Leere. Zusätzlich liegen die Schemaänderungen weiterhin in 11 manuellen Skripten unter `backend/app/migrations/` sowie in `scripts/run_migration.py` parallel zu Alembic.

- `alembic/versions/` aus `.gitignore` entfernen und die Baseline-Revision einchecken.
- Die Legacy-Skripte unter `backend/app/migrations/` als historisch kennzeichnen oder in Alembic-Revisionen überführen; neue Schemaänderungen ausschließlich als Alembic-Revisionen.
- Migrationen beim Deployment bzw. vor dem Backend-Start kontrolliert ausführen (`alembic upgrade head` in `start.sh`/Deployment-Schritt); ein fehlgeschlagener Migrationslauf muss den Start sichtbar scheitern lassen.
- Tests ergänzen, die eine bestehende ältere Datenbank auf die aktuelle Version migrieren (statt nur `create_all` gegen die Testdatenbank).
- Anleitung dokumentieren, wie eine neue oder bestehende Datenbank auf den aktuellen Stand gebracht wird (inkl. `alembic stamp` für Bestandsdatenbanken).

## Backend-Erweiterbarkeit: Datenmodell, Indikatoren, Alerts und Screener

**Priorität: Mittel / eigener Architekturentscheid** – Konsolidiert aus Maintenance-Review §2.3/§4 Prio 1 Nr. 3–5 und Security-Review M-5.

- `extended_data` normalisieren: Beim Schreiben ein festes Schema mit einer Schreibstelle einführen, statt dass jeder Leser `marketCap`/`market_cap`/`financial_ratios.market_cap` und `irWebsite`/`ir_website`/`website` kennen muss (Maintenance-Review §2.3/§4 Prio 1 Nr. 4).
- Indikator-Bibliothek konsolidieren: RSI/MACD/Bollinger existieren weiterhin in `indicators_core.py` und `technical_indicators_service.py`, Stochastik zusätzlich in `calculated_metrics/technical.py`, ATR nur dort. Ein reines Berechnungspaket (`indicators/`) ohne I/O als einzige Quelle pro Indikator für Chart, Alerts und Kennzahlen schaffen (Maintenance-Review §2.1/§4 Prio 1 Nr. 3).
- Alert-Registry einführen: Die Evaluatoren in `services/alerts/evaluators_*.py` sind freie Funktionen ohne gemeinsame Schnittstelle. Strategy-Klassen mit `evaluate(alert, market_data)` und Metadaten (Label, Einheit, Bedingungen) vom Backend ausliefern, statt `getAlertTypesForStock` im Frontend zu duplizieren (Maintenance-Review §2.3/§4 Prio 1 Nr. 5).
- Screener-Filter deklarativ definieren: Jeder Filter ist weiterhin ein eigener handgeschriebener SQL-Block in `screener_query_builder.build_query_parts` (264 Zeilen). Eine deklarative Filterdefinition mit gebundenen Parametern und Whitelist für `ORDER BY` einführen (Maintenance-Review §2.3).

## Backend-Zuverlässigkeit: Fehlerbehandlung, N+1 und Hintergrund-Jobs

**Priorität: Mittel** – Konsolidiert aus Maintenance-Review §2.4/§4 Prio 2 Nr. 9–10 und Security-Review M-7/S-7.

- Fehlerbehandlung in Services schärfen: 237× `except Exception` im Backend (davon ca. 21× mit `pass`, Schwerpunkt `yfinance/financial_data.py`) und 2× nacktes `except:` (`fundamental_data_service.py`, `time_series_utils.py`). Verschluckte Fehler loggen oder als Provider-Fehler weiterreichen; die zentralen Handler in `core/exceptions.py` sind vorhanden (Maintenance-Review §2.4, Security-Review M-7).
- Backend-N+1-Abfragen beseitigen: `admin._asset_item` (zwei Queries je Asset), `StockPeerService` (zwei Queries je Peer, lädt ohne Treffer alle Aktien) und `crud_read.get_stocks` (pro Aktie `_get_latest_stock_data`) (Maintenance-Review §2.4).
- Hintergrund-Jobs für Datenabruf einführen: Handler lesen nur aus der DB; synchrone yfinance-Abrufe (inkl. `ticker.info` an vier Stellen im Provider) laufen in Jobs statt im Request-Pfad. Der Scheduler als eigener Prozess ist unter [Verteiltes Caching](#verteiltes-caching-und-multi-prozess-betrieb) geführt (Maintenance-Review §2.4/§4 Prio 2 Nr. 10, Security-Review S-7/M-8).

## Sicherheitshärtung und Tooling (Restpunkte)

**Priorität: Mittel bis Niedrig** – Konsolidiert aus Security-Review S-8/S-9/M-2/M-3 und Maintenance-Review §2.4/§4 Prio 3 Nr. 13. Bereits in den Dezember-Plänen geführte Punkte (S-5 `str(e)`-Leaks, S-6 `DATABASE_URL`, S-7 Eingabelimits, S-8 CSP-Report-Only/Docs) bleiben dort.

- CSV-Injection schließen: `escapeCell` in `frontend/src/utils/csvUtils.js` quotet nur Anführungszeichen; Zellen, die mit `=`, `+`, `-`, `@` beginnen, werden nicht escaped und können in Tabellenkalkulationen Formeln auslösen (Security-Review S-9).
- `NoCacheMiddleware` vervollständigen: Die Präfixliste in `core/middleware.py` deckt `/settings` weiterhin nicht ab; CSP-Enforcement nach Frontend-Verifikation bleibt offen (Security-Review S-8/M-8).
- Tooling vervollständigen: Ruff-Regelsatz über `E9/F63/F7/F82` hinaus erweitern; `pyproject.toml` als Projektdatei ergänzen; Dependabot/Renovate für Python- und Frontend-Abhängigkeiten einrichten; `npm audit` mit Schwelle (`--audit-level=high`) als CI-Gate prüfen (Maintenance-Review §2.4/§4 Prio 3 Nr. 13, Security-Review M-2).
- Type-Annotations schrittweise einführen: Bei neuen und überarbeiteten Backend-Dateien Typ-Annotationen für Funktionsparameter, Rückgabewerte und öffentliche APIs ergänzen; mypy als Pre-Commit-Hook hinzufügen und schrittweise die Strenge steigern (insbesondere bei pandas/numpy/yfinance-Typen und Geldbeträgen als `float`/`int`/`Decimal`).
- Coverage-Messung einführen: Für Backend- und Frontend-Tests Coverage erheben und in CI auswerten; die großen Router (`indices.py`, `stock_data.py`) haben keine dedizierten API-Tests (Security-Review M-3, Maintenance-Review §2.5).
