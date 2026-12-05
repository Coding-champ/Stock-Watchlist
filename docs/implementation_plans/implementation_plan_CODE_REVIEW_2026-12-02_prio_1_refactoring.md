# Priorität-1-Refactoring: Vertragsstabilisierung & Watchlist-Tabellen-Modularisierung

Dieses Refactoring behebt die im Code-Review identifizierten API-Vertragsbrüche zwischen Backend und Frontend (Themes, Kursverlauf-Endpunkt und Detail-Schema), bereinigt verbliebene Debug-Reste und integriert die zehn verwaisten Tabellen-Hooks und UI-Komponenten sauber in die Watchlist-Tabelle.

## User Review & Critical Decisions

> [!IMPORTANT] Die folgenden im Dialog geklärten Entscheidungen steuern die Umsetzung und grenzen den Umfang verbindlich ab.

* **Startseiten-Verhalten (bestätigt):** Die bestehende Übersichtsseite (`overview`) bleibt als Platzhalter für die Standard-Startseite erhalten.
* **Tabellen-Modularisierung (bestätigt):** Die zehn ungenutzten Tabellen-Komponenten und Hooks werden nicht gelöscht, sondern inklusive Behebung ihrer internen Mängel vollständig in die Watchlist-Tabelle integriert.
* **Umfang (bestätigt):** Alle Punkte aus Priorität 1 werden vollständig umgesetzt (Theme-System, Kursverlauf- & Detaildaten-Vertrag, Debug-Bereinigung sowie Tabellen-Integration).

---

## 1. Overview & Core Concept

* **Was wird erreicht:** Alle Watchlist-, Detail- und Einstellungsansichten kommunizieren wieder über konsistente, fehlerfreie API-Verträge. Die Theme-Umschaltung wirkt tatsächlich auf die Design-Tokens der Oberfläche, die 52-Wochen- und Fundamental-Ansichten in den Aktiendetails zeigen konsistente Daten statt leerer Felder, und die Watchlist-Tabelle delegiert Auswahl, Sortierung, Datenabruf, Karten-Rendering, Aktionsmenü und Modals an dedizierte, wiederverwendbare Bausteine.
* **Zielgruppe:** Nutzerinnen und Nutzer der Stock-Watchlist-Anwendung (zuverlässige Darstellungen ohne stille Fehlschläge) sowie Entwicklerinnen und Entwickler (klare Modul-Grenzen ohne toten Code).
* **Kernnutzen:** Beseitigung stiller Laufzeit-Bugs und Reduzierung der Watchlist-Tabellen-Komponente von einem ~1.550-Zeilen-Monolithen auf einen schlanken Orchestrator ohne Verhaltensregression.

---

## 2. User Experience & Visual Design

* **Zentrale Nutzerflüsse:**
  * *Theme-Wechsel im Einstellungs-Popover:* Nach dem Öffnen der Einstellungen stehen alle registrierten Themes mit lokalisiertem Namen zur Auswahl. Ein Wechsel aktualisiert sofort die primären, sekundären und neutralen CSS-Custom-Properties inklusive abgeleiteter RGB-Werte, sodass Hintergründe, Karten-Schatten, Chips und Buttons konsistent umschalten.
  * *Watchlist-Karten & Sparklines:* Beim Öffnen einer Watchlist laden die Kursverläufe (Sparklines) und erweiterten 52-Wochen-Daten parallel ohne fehlerhafte Endpoint-Aufrufe. Sortier-Chips, Spalten-Sortierung, Mehrfachauswahl-Toolbar, Aktionsmenü-Portal (inkl. Verschieben/Kopieren) sowie Lösch- und Transfer-Modals verhalten sich visuell und interaktiv identisch zum bisherigen Stand.
  * *Aktiendetail-Seite:* Die Kopfzeile berechnet die tägliche Kursänderung zuverlässig aus der Preishistorie; die Tabs für Fundamentaldaten, Volumen, Risiko/Volatilität, Dividenden und Geschäftsjahresdaten zeigen strukturierte Werte; die Investor-Relations-Verlinkung wird nur bei gültiger URL gerendert; beim Laden der Kalenderdaten entstehen keine Konsolen-Logs.
* **Visuelle Identität & Theme:**
  * *Ästhetische Ausrichtung:* Beibehaltung der bestehenden modernen Karten- und Panel-Oberfläche mit weichen Schatten und Akzentverläufen.
  * *Farbpalette & Theme-Tokens:* Das Theme-System synchronisiert die primären Design-Tokens (`--brand-primary`, `--brand-primary-dark`, `--brand-primary-light`, `--brand-secondary`), die dazugehörigen RGB-Triplets (`--brand-primary-rgb`, `--brand-primary-dark-rgb`) für transparente Verläufe/Schatten sowie Text- und Flächen-Tokens (`--text-main`, `--text-muted`, `--brand-surface`).
  * *Typografie & Layout-Dichte:* Unveränderte Beibehaltung der bisherigen Skala und Karten-Grid-Abstände; Fehler in ausgelagerten Karten-Unterkomponenten (z. B. fehlende Hint-Zeile oder abweichende Klassennamen in der Performance-Kachel) werden exakt auf die bestehenden CSS-Klassen abgestimmt.
* **Interaktives Feedback & Zustände:**
  * Sämtliche Benachrichtigungen laufen ohne blockierende Browser-Alerts (`window.alert` wird durch ruhige Fallback-Behandlung ersetzt); Lade-, Leer- und Fehlerzustände in Tabellen-Modals und Detail-Tabs bleiben vollständig erhalten.

---

## 3. Key Product Decisions & Trade-Offs

* **Entscheidung 1: Konsolidierung auf den vorhandenen Price-History-Endpunkt statt Duplikat-Route**
  * *Gewählter Ansatz:* Alle Aufrufe auf den nicht existierenden `/stock-data/:id`-Endpunkt (in der Watchlist-Tabelle, im Daten-Hook und in der Aktiendetail-Seite) werden auf den bereits implementierten Endpunkt `/stocks/:id/price-history` umgestellt; zugehörige Test-Mocks werden ebenfalls angepasst.
  * *Warum:* Vermeidet doppelte Backend-Endpunkte mit identischer Aufgabe und nutzt direkt die vorhandene Filter- und Limit-Logik des Servers.
  * *Verworfene Alternative:* Einen neuen Alias-Endpunkt `/stock-data/:id` auf dem Server hinzuzufügen hätte tote API-Oberfläche konserviert statt den Vertrag zu bereinigen.

* **Entscheidung 2: Abwärtskompatibles, strukturiertes Extended-Data-Mapping auf dem Server**
  * *Gewählter Ansatz:* Die Server-Serialisierung für Aktiendetails ergänzt die flachen Felder um die vom Frontend erwarteten logischen Gruppen (`price_data`, `financial_ratios`, `balance_sheet`, `cashflow_data`, `dividend_info`, `volume_data`, `risk_metrics`, `fiscal_year_data`).
  * *Warum:* So funktionieren sowohl bestehende flache Abnehmer (z. B. Screener) als auch alle verschachtelten Detail- und Karten-Komponenten ohne fragile Client-Ratenlogik.
  * *Verworfene Alternative:* Alle Detail-Tabs im Client umzuschreiben hätte ein deutlich größeres Änderungsrisiko bedeutet und künftige Strukturierung erschwert.

* **Entscheidung 3: Reparatur der zehn Tabellen-Module während der Integration**
  * *Gewählter Ansatz:* Die verwaisten Hooks und Komponenten werden vor bzw. bei der Verdrahtung gezielt korrigiert (paralleles statt sequenzielles Laden im Daten-Hook, verschachtelte `latest_data`-Sortierung im Sortier-Hook, korrekte Argument-Reihenfolge und CSS-Klassen in der Performance-Metrik, funktionsfähige Transfer- und Chart-Aktionen im Aktionsmenü).
  * *Warum:* Blindes Austauschen gegen die bisherigen unvollständigen Extrakte würde sofortige Regressionsfehler bei Sortierung, Preisanzeige, Währungsformatierung und Menü-Aktionen auslösen.
  * *Verworfene Alternative:* Die zehn Module unverändert zu löschen hätte das Ziel verfehlt, die Watchlist-Tabelle strukturell zu verschlanken.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

### Architektur- & Komponenten-Diagramm

```
┌─────────────────────────────────────────────────────────────────────────┐
│                             Frontend (React)                            │
│                                                                         │
│  ┌──────────────────────┐        ┌───────────────────────────────────┐  │
│  │   App-Shell & Header │        │        Aktiendetail-Ansicht       │  │
│  │  • Settings-Loader   │        │  • Header & Change-Badge          │  │
│  │  • Theme-Token-Apply │        │  • Fundamental-, Risiko- &        │  │
│  └──────────┬───────────┘        │    Unternehmens-Tabs              │  │
│             │                    └─────────────────┬─────────────────┘  │
│             │                                      │                    │
│  ┌──────────▼──────────────────────────────────────▼─────────────────┐  │
│  │                  Watchlist-Tabelle (Orchestrator)                 │  │
│  │                                                                   │  │
│  │   Hooks:                                                          │  │
│  │   [useStockData] ── [useStockSorting] ── [useStockSelection]      │  │
│  │                                               └── [useActionMenu] │  │
│  │   UI-Komponenten:                                                 │  │
│  │   [SortToolbar]  [MultiSelectionToolbar]  [StockCard]             │  │
│  │                                             ├─ Sparkline          │  │
│  │                                             └─ PerformanceMetric  │  │
│  │   [ActionMenu (Portal)]  [TransferModal]  [DeleteConfirmationModal]│  │
│  └──────────┬──────────────────────────────────┬─────────────────────┘  │
└─────────────┼──────────────────────────────────┼────────────────────────┘
              │ GET /api/settings/themes         │ GET /api/stocks/:id/price-history
              │ PUT /api/settings                │ GET /api/stocks/:id/detailed
┌─────────────▼──────────────────────────────────▼────────────────────────┐
│                           Backend (Express)                             │
│                                                                         │
│  ┌──────────────────────────┐        ┌───────────────────────────────┐  │
│  │   API-Router             │───────▶│  Zentrales Daten- & Theme-    │  │
│  │  • Normalisiertes        │        │  Repository (Store)           │  │
│  │    Theme-Array           │        │  • Einheitliche THEMES-Quelle │  │
│  │  • Validierte Settings   │        │  • Strukturiertes Detailed-   │  │
│  │  • Price-History &       │        │    & Extended-Data-Mapping    │  │
│  │    Detailed-Endpunkte    │        └───────────────────────────────┘  │
│  └──────────────────────────┘                                           │
└─────────────────────────────────────────────────────────────────────────┘
```

### Datenmodell & Zustand

* **Theme-Vertrag:** Eine einzige serverseitige Theme-Definition liefert ein normalisiertes Array aus Einträgen mit `id`, `name` und `variables` (inklusive RGB-Hilfsvariablen). Das Frontend wendet diese CSS-Variablen beim Laden und bei jedem Theme-Wechsel direkt auf das Dokument-Wurzelelement an.
* **Kursverlauf & Sparklines:** Der Endpunkt für Kursverläufe liefert Zeitreihen-Einträge mit Datum und Schlusskurs (`date`, `close`, `price`). Der Tabellen-Daten-Hook extrahiert daraus sowohl `values` als auch `timestamps`, sodass Tagesveränderung, Watchlist-Laufzeit-Performance und Zeitstempel konsistent berechnet werden.
* **Erweiterte Aktiendaten:** Die Detail-Serialisierung bildet sowohl flache Kennzahlen als auch die strukturierten Unterobjekte (`price_data`, `financial_ratios`, `balance_sheet`, `cashflow_data`, `dividend_info`, `volume_data`, `risk_metrics`, `fiscal_year_data`) konsistent ab.

### Interaktions- & State-Mapping

* **Tabellen-Sortierung & Filter:** Die Sortier-Chips und Spaltenköpfe steuern den Sortier-Hook, der sowohl Performance-Scores (aus Sparkline- und 52-Wochen-Daten) als auch verschachtelte Marktdaten (`current_price`, `pe_ratio`, `rsi`, `volatility`) sowie Stammdaten zuverlässig vergleicht.
* **Mehrfachauswahl & Modals:** Über die Auswahl-Toolbar und das Aktionsmenü lassen sich einzelne oder mehrere Aktien markieren, über das Transfer-Modal in andere Watchlists verschieben/kopieren oder über das Bestätigungs-Modal entfernen; nach Abschluss wird die Liste neu geladen und genau ein zusammenfassender Toast ausgelöst.
* **Aktionsmenü (Portal):** Öffnen, Positionierung relativ zum Trigger-Element (mit Viewport-Randkorrektur), Inline-Transfer-Auswahl, Escape-/Outside-Click-Schließen sowie Chart-/Alarm-/Beobachtungs-Callbacks laufen gebündelt über den Menü-Hook und die Portal-Komponente.

### Verifizierte Sicherheits- & Robustheitsmaßnahmen

* **Strikte Eingabe-Allowlists bei Settings:** Eingehende Theme-IDs, `display_mode`- und `default_page`-Werte werden serverseitig gegen explizite Allowlists geprüft, bevor der Zustand aktualisiert wird.
* **Sichere Parameter-Grenzen:** Numerische Pfad- und Query-Parameter (z. B. Aktien-IDs und `limit`) werden validiert und auf sichere Bereiche begrenzt, sodass ungültige Eingaben kontrollierte `400`/`404`-Antworten liefern.
* **Sicheres Link-Rendering:** Externe Unternehmens-Websites (`irWebsite`) werden nur dann als Anker-Link mit `rel="noopener noreferrer"` gerendert, wenn tatsächlich eine gültige `http:`- oder `https:`-URL vorliegt.
