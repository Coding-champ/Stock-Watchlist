# API-Routen-Inventar: `/stocks` vs. `/stock-data`

Stand: Phase D (2026-12-15). Kanonischer Präfix ist **`/stocks`**; `/stock-data` bleibt
für Chart-, Metrik- und Volume-Profile-Endpunkte bestehen, die es nur dort gibt.
Doppelte Ressourcenoperationen unter `/stock-data` sind als Legacy-Aliase markiert
(`deprecated=True` in OpenAPI) und werden nicht mehr weiterentwickelt. Sie bleiben
funktionsfähig, bis alle Aufrufer migriert sind.

## Kanonisch unter `/stocks`

| Pfad | Methode | Frontend-Nutzung |
| --- | --- | --- |
| `/stocks/{stock_id}/price-history` | GET | `useStockData.js`, `useStockDetailData.js`, `useCalculatedMetrics.js` |
| `/stocks/{stock_id}/price-history/refresh` | POST | Backend-API (kein Frontend-Aufruf) |
| `/stocks/{stock_id}/fundamentals` | GET | `useStockDetailData.js` |
| `/stocks/{stock_id}/fundamentals/refresh` | POST | Backend-API (kein Frontend-Aufruf) |
| `/stocks/{stock_id}/fundamentals/timeseries` | GET | nur `/stocks` |
| `/stocks/{stock_id}/calendar` | GET | `useStockDetailData.js` |
| `/stocks/{stock_id}/extended-data` | GET | Detailansicht |
| `/stocks/{stock_id}/detailed` | GET | `useStockData.js`, `useStockDetailData.js` |
| `/stocks/{stock_id}/with-calculated-metrics` | GET | Backend-API |
| `/stocks/{stock_id}/fast-data` | GET | Backend-API |
| `/stocks/{stock_id}/update-market-data` | POST | `StocksSection.js` |
| `/stocks/{stock_id}/analyst-ratings` | GET | Backend-API |
| `/stocks/{stock_id}/peers` | GET | Backend-API |
| `/stocks/{stock_id}/seasonality` | GET | Backend-API |
| `/stocks/{stock_id}/data-quality` | GET | Backend-API |
| `/stocks/{stock_id}/benchmark-comparison` | GET | `useBenchmarkComparison.js` |
| `/stocks/earnings-batch` | POST | `EarningsView.js` |
| `/stocks/search/{query}` | GET | `StockModal.js` |
| `/stocks/search-db/` | GET | `StockSearchBar.js`, `IndexDetailPage.js`, `TopFlopsPanel.js` |
| `/stocks/performance` | GET | `PerformanceGallery.js` |

## Nur unter `/stock-data` (kanonisch dort)

| Pfad | Methode | Frontend-Nutzung |
| --- | --- | --- |
| `/stock-data/{stock_id}/chart` | GET | `useCalculatedMetrics.js`, `DrawdownChartTooltip.js` |
| `/stock-data/{stock_id}/chart/intraday` | GET | Backend-API |
| `/stock-data/{stock_id}/technical-indicators` | GET | `useCalculatedMetrics.js` |
| `/stock-data/{stock_id}/calculated-metrics` | GET | `useCalculatedMetrics.js` |
| `/stock-data/{stock_id}/divergence-analysis` | GET | Backend-API |
| `/stock-data/{stock_id}/volume-profile` | GET | `VolumeProfile.js`, `VolumeProfileOverlay.js` |
| `/stock-data/{stock_id}/volume-profile/summary` | GET | Backend-API |

## Legacy-Aliase unter `/stock-data` (deprecated, Migration auf `/stocks`)

| Legacy-Pfad | Kanonischer Pfad | Unterschied |
| --- | --- | --- |
| `GET /stock-data/{id}/price-history` | `GET /stocks/{id}/price-history` | Legacy liefert `data` als Dict-Liste ohne `id`/`stock_id`/`created_at`; kanonisch typisiert via `HistoricalPriceResponse` |
| `POST /stock-data/{id}/refresh-history` | `POST /stocks/{id}/price-history/refresh` | Legacy: `records_saved`; kanonisch: `records_updated` |
| `GET /stock-data/{id}/fundamentals` | `GET /stocks/{id}/fundamentals` | Legacy liefert `quarters` (Dicts ohne IDs); kanonisch `data` mit `StockFundamentalData` |
| `POST /stock-data/{id}/refresh-fundamentals` | `POST /stocks/{id}/fundamentals/refresh` | Legacy: `quarters_saved`; kanonisch: `records_updated` |

## Migrationspfad

1. Frontend-Aufrufer auf die kanonischen `/stocks`-Pfade umstellen (derzeit keine
   Frontend-Aufrufe auf die Legacy-Aliase gefunden).
2. Legacy-Aliase in OpenAPI als deprecated markiert lassen, bis externe Clients
   migriert sind.
3. Entfernung der Aliase erst nach Ankündigung und Prüfung der Zugriffslogs.
