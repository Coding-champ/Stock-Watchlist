import { useMemo, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import API_BASE from '../config';

async function fetchJson(url) {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`HTTP ${response.status}`);
  }
  return response.json();
}

function extractLatestNumber(maybeArray) {
  if (!maybeArray) return null;
  if (Array.isArray(maybeArray) && maybeArray.length > 0) {
    for (let i = maybeArray.length - 1; i >= 0; i--) {
      const v = maybeArray[i];
      if (v !== null && v !== undefined && typeof v === 'number' && !Number.isNaN(v)) {
        return v;
      }
      if (v && typeof v === 'object') {
        const candidate = v.value ?? v.y ?? v.vwap ?? v.sma ?? null;
        if (typeof candidate === 'number' && !Number.isNaN(candidate)) {
          return candidate;
        }
      }
    }
  }
  if (typeof maybeArray === 'number' && !Number.isNaN(maybeArray)) {
    return maybeArray;
  }
  return null;
}

/**
 * Declarative React Query hook for CalculatedMetricsTab.
 * Replaces manual AbortController waterfall and state synchronization.
 */
export function useCalculatedMetrics(stockId, { isActive = true, prefetch = false, chartLatestVwap = null } = {}) {
  const shouldLoad = Boolean(stockId && (isActive || prefetch));

  const metricsQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stock-data/${stockId}/calculated-metrics`],
    enabled: shouldLoad,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    queryFn: () => fetchJson(`${API_BASE}/stock-data/${stockId}/calculated-metrics`)
  });

  const hasSma50 = metricsQuery.data?.metrics?.basic_indicators?.sma_50 != null;
  const hasSma200 = metricsQuery.data?.metrics?.basic_indicators?.sma_200 != null;

  const smaFallbackQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stock-data/${stockId}/technical-indicators?period=1y&indicators=sma_50&indicators=sma_200`],
    enabled: shouldLoad && Boolean(metricsQuery.data) && (!hasSma50 || !hasSma200),
    staleTime: 60000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      try {
        return await fetchJson(
          `${API_BASE}/stock-data/${stockId}/technical-indicators?period=1y&indicators=sma_50&indicators=sma_200`
        );
      } catch {
        return null;
      }
    }
  });

  const hasChartVwapOverride = typeof chartLatestVwap === 'number' && !Number.isNaN(chartLatestVwap);

  const vwapQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stock-data/${stockId}/technical-indicators?period=1y&indicators=vwap`],
    enabled: shouldLoad && Boolean(metricsQuery.data),
    staleTime: 60000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      try {
        return await fetchJson(
          `${API_BASE}/stock-data/${stockId}/technical-indicators?period=1y&indicators=vwap`
        );
      } catch {
        return null;
      }
    }
  });

  const vwapFromIndicators = useMemo(
    () => extractLatestNumber(vwapQuery.data?.indicators?.vwap),
    [vwapQuery.data]
  );

  const chartFallbackQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stock-data/${stockId}/chart?period=1y&include_volume=true`],
    enabled: shouldLoad && Boolean(metricsQuery.data) && !hasChartVwapOverride && vwapQuery.isFetched && vwapFromIndicators === null,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      try {
        return await fetchJson(`${API_BASE}/stock-data/${stockId}/chart?period=1y&include_volume=true`);
      } catch {
        return null;
      }
    }
  });

  const vwapFromChartFallback = useMemo(() => {
    const chartJson = chartFallbackQuery.data;
    if (!chartJson) return null;
    const closes = Array.isArray(chartJson.close) ? chartJson.close : [];
    const volumes = Array.isArray(chartJson.volume) ? chartJson.volume : [];
    const n = Math.min(20, closes.length, volumes.length);
    let volSum = 0;
    let pwSum = 0;
    for (let i = closes.length - n; i < closes.length; i++) {
      const close = closes[i];
      const vol = volumes[i];
      if (typeof close === 'number' && typeof vol === 'number' && vol > 0) {
        pwSum += close * vol;
        volSum += vol;
      }
    }
    return volSum > 0 ? pwSum / volSum : null;
  }, [chartFallbackQuery.data]);

  const histFallbackQuery = useQuery({
    queryKey: ['api', `${API_BASE}/stocks/${stockId}/price-history?limit=20`],
    enabled:
      shouldLoad &&
      Boolean(metricsQuery.data) &&
      !hasChartVwapOverride &&
      vwapQuery.isFetched &&
      vwapFromIndicators === null &&
      chartFallbackQuery.isFetched &&
      vwapFromChartFallback === null,
    staleTime: 60000,
    refetchOnWindowFocus: false,
    retry: false,
    queryFn: async () => {
      try {
        return await fetchJson(`${API_BASE}/stocks/${stockId}/price-history?limit=20`);
      } catch {
        return null;
      }
    }
  });

  const vwapFromHistFallback = useMemo(() => {
    const histJson = histFallbackQuery.data;
    if (!histJson) return null;
    const priceRecords = Array.isArray(histJson.data)
      ? histJson.data
      : (Array.isArray(histJson) ? histJson : []);
    let volSum = 0;
    let pwSum = 0;
    for (const r of priceRecords) {
      const close = r?.close ?? r?.price ?? r?.close_price ?? null;
      const vol = r?.volume ?? r?.vol ?? null;
      if (typeof close === 'number' && typeof vol === 'number' && vol > 0) {
        pwSum += close * vol;
        volSum += vol;
      }
    }
    return volSum > 0 ? pwSum / volSum : null;
  }, [histFallbackQuery.data]);

  const metrics = useMemo(() => {
    const raw = metricsQuery.data;
    if (!raw) return null;

    const sma50Val = extractLatestNumber(smaFallbackQuery.data?.indicators?.sma_50);
    const sma200Val = extractLatestNumber(smaFallbackQuery.data?.indicators?.sma_200);
    if (sma50Val === null && sma200Val === null) {
      return raw;
    }

    return {
      ...raw,
      metrics: {
        ...(raw.metrics || {}),
        basic_indicators: {
          ...(raw.metrics?.basic_indicators || {}),
          ...(sma50Val !== null && !hasSma50 ? { sma_50: sma50Val } : {}),
          ...(sma200Val !== null && !hasSma200 ? { sma_200: sma200Val } : {})
        }
      }
    };
  }, [metricsQuery.data, smaFallbackQuery.data, hasSma50, hasSma200]);

  const { vwapData, vwapFallbackUsed } = useMemo(() => {
    let currentVwap = vwapFromIndicators;
    let fallbackUsed = false;

    if (currentVwap === null && vwapFromChartFallback !== null) {
      currentVwap = vwapFromChartFallback;
      fallbackUsed = true;
    }
    if (currentVwap === null && vwapFromHistFallback !== null) {
      currentVwap = vwapFromHistFallback;
      fallbackUsed = true;
    }

    if (hasChartVwapOverride) {
      currentVwap = chartLatestVwap;
      fallbackUsed = false;
    }

    if (currentVwap === null) {
      return { vwapData: null, vwapFallbackUsed: false };
    }

    const currentPrice =
      extractLatestNumber(vwapQuery.data?.close) ||
      extractLatestNumber(vwapQuery.data?.close_price) ||
      (typeof metrics?.metrics?.basic_indicators?.current_price === 'number'
        ? metrics.metrics.basic_indicators.current_price
        : null);

    return {
      vwapData: { current: currentVwap, currentPrice },
      vwapFallbackUsed: fallbackUsed
    };
  }, [
    vwapFromIndicators,
    vwapFromChartFallback,
    vwapFromHistFallback,
    hasChartVwapOverride,
    chartLatestVwap,
    vwapQuery.data,
    metrics
  ]);

  const refetchAll = useCallback(async () => {
    await metricsQuery.refetch();
    await vwapQuery.refetch();
  }, [metricsQuery, vwapQuery]);

  return {
    metrics,
    vwapData,
    vwapFallbackUsed,
    loading: metricsQuery.isLoading && !metricsQuery.data,
    isFetching: metricsQuery.isFetching,
    error: metricsQuery.error ? 'Fehler beim Laden der Metriken. Bitte versuche es später erneut.' : null,
    lastUpdated: metricsQuery.dataUpdatedAt ? new Date(metricsQuery.dataUpdatedAt) : null,
    loadMetrics: refetchAll
  };
}

export default useCalculatedMetrics;
