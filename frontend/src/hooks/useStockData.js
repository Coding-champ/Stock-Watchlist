import { useState, useEffect, useRef } from 'react';
import { apiJson } from './useApiQuery';
import { SPARKLINE_POINT_LIMIT } from '../constants/stockTable';

function extractPriceRows(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.price_series)) return payload.price_series;
  return [];
}

function normalizePriceRows(payload) {
  return extractPriceRows(payload)
    .map((entry) => ({
      price: entry?.close ?? entry?.price ?? entry?.current_price,
      timestamp: entry?.date ?? entry?.timestamp ?? null,
    }))
    .filter((entry) => typeof entry.price === 'number' && !Number.isNaN(entry.price))
    .sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));
}

function getSparklineCacheKey(stock) {
  return `${stock.id}:${stock.watchlist_added_at || ''}`;
}

export function getSparklineSeriesForStock(stock, seriesById) {
  const series = seriesById[stock.id];
  return series && series.watchlistAddedAt === (stock.watchlist_added_at || null)
    ? series
    : null;
}

export function useStockData(stocks) {
  const [sparklineSeries, setSparklineSeries] = useState({});
  const [extendedDataMap, setExtendedDataMap] = useState({});
  const fetchedExtendedIdsRef = useRef(new Set());
  const fetchedSparklineKeysRef = useRef(new Set());

  useEffect(() => {
    if (!stocks || stocks.length === 0) {
      setSparklineSeries({});
      fetchedSparklineKeysRef.current.clear();
      return undefined;
    }

    const pendingStocks = stocks.filter((stock) => (
      !fetchedSparklineKeysRef.current.has(getSparklineCacheKey(stock))
    ));
    if (pendingStocks.length === 0) {
      return undefined;
    }

    let cancelled = false;

    const loadSparklines = async () => {
      const responses = await Promise.all(
        pendingStocks.map(async (stock) => {
          const watchlistAddedAt = stock.watchlist_added_at || null;
          try {
            const query = watchlistAddedAt
              ? `?start_date=${encodeURIComponent(watchlistAddedAt.slice(0, 10))}`
              : `?limit=${SPARKLINE_POINT_LIMIT}`;
            const payload = await apiJson(`/stocks/${stock.id}/price-history${query}`, {
              headers: { Accept: 'application/json' },
            });
            let rows = normalizePriceRows(payload);

            // Liegt die Aufnahme nach dem letzten gespeicherten Kurs (z. B.
            // am Wochenende kopiert), liefert die Datumsabfrage keine Zeilen.
            // Dann auf die jüngsten Kurse zurückfallen, damit Chart und
            // Performance-Werte nicht leer bleiben.
            if (rows.length === 0) {
              const fallbackPayload = await apiJson(
                `/stocks/${stock.id}/price-history?limit=${SPARKLINE_POINT_LIMIT}`,
                { headers: { Accept: 'application/json' } },
              );
              rows = normalizePriceRows(fallbackPayload);
            }

            return {
              id: stock.id,
              cacheKey: getSparklineCacheKey(stock),
              watchlistAddedAt,
              values: rows.map((entry) => entry.price),
              timestamps: rows.map((entry) => entry.timestamp),
            };
          } catch (error) {
            console.error(`Fehler beim Laden der Kursverlaufdaten für Aktie ${stock.id}:`, error);
            return {
              id: stock.id,
              cacheKey: getSparklineCacheKey(stock),
              watchlistAddedAt,
              values: [],
              timestamps: [],
            };
          }
        })
      );

      if (cancelled) {
        return;
      }

      const updates = {};
      responses.forEach(({ id, cacheKey, watchlistAddedAt, values, timestamps }) => {
        fetchedSparklineKeysRef.current.add(cacheKey);
        updates[id] = { values, timestamps, watchlistAddedAt };
      });

      setSparklineSeries((prev) => ({ ...prev, ...updates }));
    };

    loadSparklines();

    return () => {
      cancelled = true;
    };
  }, [stocks]);

  useEffect(() => {
    if (!stocks || stocks.length === 0) {
      setExtendedDataMap({});
      fetchedExtendedIdsRef.current.clear();
      return undefined;
    }

    const pendingStocks = stocks.filter((stock) => !fetchedExtendedIdsRef.current.has(stock.id));
    if (pendingStocks.length === 0) {
      return undefined;
    }

    let cancelled = false;

    const loadExtendedData = async () => {
      const responses = await Promise.all(
        pendingStocks.map(async (stock) => {
          try {
            const data = await apiJson(`/stocks/${stock.id}/detailed`, {
              headers: { Accept: 'application/json' },
            });
            return { id: stock.id, extended: data?.extended_data || null };
          } catch (error) {
            console.error(`Fehler beim Laden erweiterter Daten für Aktie ${stock.id}:`, error);
            return { id: stock.id, extended: null };
          }
        })
      );

      if (cancelled) {
        return;
      }

      const updates = {};
      responses.forEach(({ id, extended }) => {
        fetchedExtendedIdsRef.current.add(id);
        updates[id] = extended;
      });

      setExtendedDataMap((prev) => ({ ...prev, ...updates }));
    };

    loadExtendedData();

    return () => {
      cancelled = true;
    };
  }, [stocks]);

  return {
    sparklineSeries,
    extendedDataMap,
  };
}
