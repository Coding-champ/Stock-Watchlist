# Indices Integration – Status

Stand: 20.11.2025

## Implementiert

- ✅ Backend-Ordnerstruktur (`backend/app/services/indices/`)
- ✅ Datenmodelle (`MarketIndex`, `IndexConstituent`)
- ✅ Index Data Service (Preisdaten via `AssetPriceService`)
- ✅ Constituent Management Service
- ✅ API-Endpoints Kern:
  - GET `/indices/` (Liste)
  - GET `/indices/{ticker}` (Details)
  - GET `/indices/{ticker}/constituents` (Bestandteile)
  - GET `/indices/{ticker}/statistics` (umfangreiche Statistiken)
  - GET `/indices/{ticker}/sector-breakdown` (Sektoranalyse)
- ✅ Index-Overview mit Regionen-Gruppierung
- ✅ Index-Detail-Seite (Chart + Stats + Constituents)
- ✅ Benchmark-Vergleich (Stock Market Context Tab in `StockDetailPage` – Beta, Korrelation, Relative Performance, Drawdowns)
- ✅ Sektor-Analyse (PieChart, BarChart & Tabelle)
- ✅ Navigation "Indizes" im Hauptmenü
- ✅ Korrelationsmatrix:
  - Backend: `ComparisonService.get_correlation_matrix` + Endpoint `GET /indices/correlation-matrix`
  - Frontend: `CorrelationHeatmap` Komponente + Navigationseintrag "Korrelationen"
- ✅ Market Breadth:
  - Backend: `MarketBreadthService` (SMA200-Breite, klassische A/D-Breite, New Highs/Lows, History, McClellan-Oszillator)
  - Endpoints: `GET /indices/{symbol}/breadth`, `GET /indices/{symbol}/breadth/history` (jeweils mit `mode=sma200|classic|mcclellan`)
  - Frontend: Integration direkt im Indizes-Overview (kein eigener Tab) via `MarketBreadthDashboard` mit:
    - SMA200-Breite: netto (Über − Unter SMA200) kumuliert (Tage 30/60/90)
    - Klassisch: A/D-Linie (kumuliert · Tage 30/60/90)
    - McClellan: McClellan-Oszillator (EMA19 − EMA39 auf (Adv − Dec), basierend auf klassischer A/D)
    - Aktueller Snapshot (Gauge) passend zum gewählten Modus
    - Multi-Day neue Hochs vs. Tiefs (Stacked Bar, tägliche History)
- ✅ Multi-Day Erweiterung: tägliche `new_highs`/`new_lows` in History integriert
- ✅ Days Selector für Market Breadth (30/60/90)
- ✅ Tops/Flops des Tages:
  - Backend: `IndexService.get_index_top_flops` – berechnet Tages-Gewinner/-Verlierer basierend auf täglicher %-Veränderung
  - Endpoint: `GET /indices/{ticker_symbol}/top-flops?limit=5`
  - Frontend: `TopFlopsPanel` Komponente mit zweispaltiger Darstellung (Top 5 / Flop 5)
  - Features: Pill-Indikatoren (↑/↓), Sektor-Badges, Card-Shadows, Hover-Effekte
