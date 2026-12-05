import { useState, useEffect, useRef } from 'react';
import API_BASE from '../config';
import { SPARKLINE_POINT_LIMIT } from '../constants/stockTable';

function extractPriceRows(payload) {
  if (Array.isArray(payload)) return payload;
  if (Array.isArray(payload?.data)) return payload.data;
  if (Array.isArray(payload?.price_series)) return payload.price_series;
  return [];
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
            const url = `${API_BASE}/stocks/${stock.id}/price-history${query}`;
            const response = await fetch(url, {
              headers: { Accept: 'application/json' },
            });
            if (!response.ok) {
              throw new Error(`Request failed: ${response.status}`);
            }
            const payload = await response.json();
            const rows = extractPriceRows(payload)
              .map((entry) => ({
                price: entry?.close ?? entry?.price ?? entry?.current_price,
                timestamp: entry?.date ?? entry?.timestamp ?? null,
              }))
              .filter((entry) => typeof entry.price === 'number' && !Number.isNaN(entry.price))
              .sort((a, b) => new Date(a.timestamp || 0) - new Date(b.timestamp || 0));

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
            const url = `${API_BASE}/stocks/${stock.id}/detailed`;
            const response = await fetch(url, {
              headers: { Accept: 'application/json' },
            });
            if (!response.ok) {
              throw new Error(`Request failed: ${response.status}`);
            }
            const data = await response.json();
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
