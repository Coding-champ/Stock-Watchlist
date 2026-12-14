# Backlog

## Backend-Deprecation-Warnungen bereinigen

**Priorität: Mittel** – Der Changelog hält 68 bestandene Backend-Tests in CI fest. Der lokale Testlauf vom 12.12.2026 konnte die API-Tests wegen der nicht initialisierten PostgreSQL-Testdatenbank nicht ausführen. In einem früheren Lauf wurden außerdem Deprecation-Warnungen ausgegeben; diese sind überwiegend wiederholte Ausgaben derselben Warnungen, keine 231 verschiedenen Fehler.

- Projektcode modernisieren:
  - `datetime.utcnow()` auf zeitzonenbewusste UTC-Zeitwerte umstellen.
  - SQLAlchemy-Import von `declarative_base()` auf `sqlalchemy.orm` aktualisieren.
  - Klassenbasierte Pydantic-`Config` durch `ConfigDict` ersetzen.
  - FastAPI-`@app.on_event`-Handler in einen Lifespan-Handler migrieren.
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

**Priorität: Niedrig / skalierungsabhängig** – Der aktuelle Cache und Rate-Limiter sind prozesslokal. Redis oder ein anderer gemeinsamer Speicher ist erst nötig, wenn mehrere App-Worker/Instanzen oder ein entsprechender Lastbedarf vorgesehen sind.

- Bei Bedarf Redis-Adapter für Cache und Rate-Limits ergänzen.
- TTL, Invalidierung, Ausfallverhalten und Monitoring fachlich definieren.
- Scheduler als dedizierten Worker betreiben; keine mehrfachen Jobs durch mehrere Web-Worker.

## Frontend- und Plattformmodernisierung

**Priorität: Niedrig**

- TypeScript schrittweise einführen (zunächst API-Verträge und Utils); im Prio-4-Plan wurde es bewusst zurückgestellt.
- CSS-Strategie über die bereits migrierten Bereiche hinaus konsolidieren; globale Styles und Inline-Styles schrittweise abbauen.
- Internationalisierung für derzeit fest im JSX hinterlegte Texte prüfen.
- Barrierefreiheit systematisch prüfen (Tastaturbedienung, Fokusführung, Labels und Statusmeldungen) und Frontend-Fehlergrenzen je Hauptansicht evaluieren.
- Doppelte Frontend-Konstanten wie Alert-Typen und Beobachtungsgründe sowie überlappende Formatierungs-Utils durch einen stabilen gemeinsamen Vertrag ersetzen.
- Frontend-Code-Splitting weiter ausbauen, falls sich der große Haupt-Chunk nach dem aktuellen Vite-Upgrade weiterhin messbar auf Ladezeiten auswirkt.

## Frontend-Modularisierung und Datenabruf

**Priorität: Niedrig / nach Restplan** – Der Restplan beschränkt Frontend-Arbeit auf Lazy-Loading und die Earnings-Batch-Anbindung. Die folgenden Review-Reste bleiben ein eigenes Vorhaben.

- Verbliebene große UI-Module weiter zerlegen, statt nur per Route nachzuladen: insbesondere `StocksSection.js`, `SeasonalityTab.js`, `App.js` und das globale `App.css`.
- Komponenten nicht weiter flach unter `frontend/src/components/` ansammeln; bestehende lose Dateien analog zu `alerts/`, `chart/` und `stock-detail/` in fachliche Unterordner überführen.
- Verbliebene Fetch-Muster vereinheitlichen: `useApi` mit imperativem `queryClient.fetchQuery` zugunsten deklarativer `useQuery`/`useApiQuery`-Hooks abbauen, sobald keine Aufrufer mehr davon abhängen.

## API- und Repository-Weiterentwicklung

**Priorität: Niedrig / eigener Architekturentscheid** – Diese Punkte haben größere Kompatibilitäts- oder Betriebsfolgen.

- API-Versionierung (`/api/v1`) planen und Migration bestehender Clients/Legacy-Routen definieren.
- Docker/Compose für reproduzierbares lokales Setup und Postgres-Onboarding ergänzen.
- Lizenz- und Contributor-Dokumentation prüfen bzw. ergänzen.
- Vollständiges DB-Query-Profiling und Index-Tuning erst anhand realer Last- und `EXPLAIN ANALYZE`-Messungen durchführen.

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
